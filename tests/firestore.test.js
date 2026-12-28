import { test, before, after, beforeEach } from 'node:test';
import { rejects } from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, collection, setDoc, getDoc, getDocs, updateDoc, deleteDoc, query, where, limit } from 'firebase/firestore';
let env;
const claims=email=>({email,email_verified:true,firebase:{sign_in_provider:'google.com'}});
const adminDoc=(role,active=true,rev=1)=>({role,active,rev});
const content=(published=true,rev=1)=>({title:'Hebahan ujian',category:'Komuniti',date:'2026',body:'Maklumat ujian.',link:'',published,sort:1,rev});
const member={name:'Ahli Ujian',role:'AJK',image:'',published:true,sort:1,rev:1};
const home={title:'PKSDS',description:'Komuniti',image:'assets/home-0.jpg',caption:'Foto warga',rev:1};
const anon=()=>env.unauthenticatedContext().firestore();
const signed=(email,uid=email)=>env.authenticatedContext(uid,claims(email)).firestore();
const owner=()=>signed('owner@example.com');
const admin=()=>signed('admin@example.com');
const editor=()=>signed('editor@example.com');
const revoked=()=>signed('revoked@example.com');
const nobody=()=>signed('nobody@example.com');
before(async()=>{env=await initializeTestEnvironment({projectId:'demo-pksds',firestore:{rules:readFileSync('firestore.rules','utf8')}})});
after(async()=>{await env.cleanup()});
beforeEach(async()=>{
 await env.clearFirestore();
 await env.withSecurityRulesDisabled(async ctx=>{
  const db=ctx.firestore();
  await Promise.all([
   setDoc(doc(db,'admins','owner@example.com'),adminDoc('super_admin')),
   setDoc(doc(db,'admins','admin@example.com'),adminDoc('admin')),
   setDoc(doc(db,'admins','editor@example.com'),adminDoc('editor')),
   setDoc(doc(db,'admins','revoked@example.com'),adminDoc('editor',false)),
   setDoc(doc(db,'notices','published'),content(true)),
   setDoc(doc(db,'notices','draft'),content(false)),
   setDoc(doc(db,'news','published'),{...content(true),image:'assets/bencana-1.jpg'}),
   setDoc(doc(db,'news','draft'),content(false)),
   setDoc(doc(db,'members','m1'),member),
   setDoc(doc(db,'settings','home'),home)
  ]);
 });
});
test('Visitor can read published records and settings, but not drafts or admin list',async()=>{
 const db=anon();
 await assertSucceeds(getDoc(doc(db,'settings','home')));
 await assertSucceeds(getDoc(doc(db,'notices','published')));
 await assertFails(getDoc(doc(db,'notices','draft')));
 await assertSucceeds(getDocs(query(collection(db,'notices'),where('published','==',true),limit(100))));
 await assertFails(getDocs(query(collection(db,'notices'),limit(100))));
 await assertFails(getDoc(doc(db,'admins','owner@example.com')));
 await assertFails(setDoc(doc(db,'notices','illegal'),content()));
});
test('Editor can manage notices, read drafts, and cannot edit members or settings',async()=>{
 let db=editor();
 await assertSucceeds(getDocs(query(collection(db,'notices'),limit(100))));
 await assertSucceeds(setDoc(doc(db,'notices','new'),content()));
 await assertSucceeds(updateDoc(doc(db,'notices','published'),{body:'Disemak',rev:2}));
 await assertFails(setDoc(doc(db,'members','illegal'),member));
 await assertFails(updateDoc(doc(db,'settings','home'),{title:'Tidak boleh',rev:2}));
 await assertFails(setDoc(doc(db,'admins','illegal@example.com'),adminDoc('admin')));
});
test('Admin can manage portal settings and delegate Editor access only',async()=>{
 let db=admin();
 await assertSucceeds(setDoc(doc(db,'members','m2'),member));
 await assertSucceeds(updateDoc(doc(db,'settings','home'),{title:'Baharu',rev:2}));
 await assertSucceeds(setDoc(doc(db,'settings','contact'),{whatsapp:'https://example.com',facebook:'',rev:1}));
 await assertFails(setDoc(doc(db,'admins','new@example.com'),adminDoc('admin')));
 await assertSucceeds(getDoc(doc(db,'admins','new@example.com')));
 await assertSucceeds(setDoc(doc(db,'admins','new@example.com'),adminDoc('editor')));
 await assertSucceeds(getDoc(doc(db,'admins','new@example.com')));
 await assertSucceeds(getDocs(query(collection(db,'admins'),where('role','==','editor'),limit(100))));
 await assertFails(getDocs(query(collection(db,'admins'),limit(100))));
 await assertFails(getDoc(doc(db,'admins','owner@example.com')));
 await assertSucceeds(updateDoc(doc(db,'admins','new@example.com'),{active:false,rev:2}));
 await assertFails(setDoc(doc(signed('new@example.com'),'news','new'),content()));
 await assertFails(updateDoc(doc(db,'admins','new@example.com'),{role:'admin',active:true,rev:3}));
 await assertFails(updateDoc(doc(db,'admins','admin@example.com'),{role:'editor',rev:2}));
 await assertFails(updateDoc(doc(db,'admins','owner@example.com'),{role:'editor',rev:2}));
 await assertFails(deleteDoc(doc(db,'admins','new@example.com')));
});
test('Owner can grant and revoke delegated access, but not create or change a Super Admin',async()=>{
 let db=owner();
 await assertSucceeds(getDocs(query(collection(db,'admins'),limit(100))));
 await assertSucceeds(setDoc(doc(db,'admins','new@example.com'),adminDoc('editor')));
 await assertSucceeds(updateDoc(doc(db,'admins','new@example.com'),{active:false,rev:2}));
 await assertFails(setDoc(doc(db,'admins','spoof@example.com'),adminDoc('super_admin')));
 await assertFails(updateDoc(doc(db,'admins','owner@example.com'),{active:false,rev:2}));
 await assertFails(deleteDoc(doc(db,'admins','owner@example.com')));
});
test('Unlisted, revoked, unverified and non-Google users cannot write',async()=>{
 const invalid=env.authenticatedContext('unverified',{email:'editor@example.com',email_verified:false,firebase:{sign_in_provider:'google.com'}}).firestore();
 const password=env.authenticatedContext('password',{email:'editor@example.com',email_verified:true,firebase:{sign_in_provider:'password'}}).firestore();
 for(const db of [nobody(),revoked(),invalid,password]) await assertFails(setDoc(doc(db,'notices','illegal'),content()));
 await assertSucceeds(getDoc(doc(nobody(),'admins','nobody@example.com'))); // signed-in user can check own nonexistent grant
});
test('Validation rejects oversized images, undeclared fields and stale revisions',async()=>{
 const db=admin();
 await assertFails(setDoc(doc(db,'members','bad'),{...member,image:'x'.repeat(200001)}));
 await assertFails(setDoc(doc(db,'members','private'),{...member,phone:'1234'}));
 await assertFails(updateDoc(doc(db,'notices','published'),{body:'stale',rev:1}));
 await assertSucceeds(updateDoc(doc(db,'notices','published'),{body:'current',rev:2}));
 await assertFails(updateDoc(doc(db,'notices','published'),{body:'stale',rev:2}));
});
test('Only owner can initialize setup marker once',async()=>{
 await assertFails(setDoc(doc(admin(),'settings','setup'),{seeded:true}));
 await assertSucceeds(setDoc(doc(owner(),'settings','setup'),{seeded:true}));
 await assertFails(setDoc(doc(owner(),'settings','setup'),{seeded:true}));
});
test('Initial archive import succeeds atomically with the exact seed documents and cannot overwrite',async()=>{
 const {DEFAULT}=await import('../public/seed-data.js');
 const {runTransaction}=await import('firebase/firestore');
 await env.clearFirestore();
 await env.withSecurityRulesDisabled(ctx=>setDoc(doc(ctx.firestore(),'admins','owner@example.com'),adminDoc('super_admin')));
 const db=owner(),groups=['news','notices','activities','members','gallery'];
 const seed=()=>runTransaction(db,async tx=>{
  const marker=doc(db,'settings','setup');
  if((await tx.get(marker)).exists())throw Error('already seeded');
  const keys=[doc(db,'settings','home'),doc(db,'settings','contact')];
  for(const g of groups)for(const item of DEFAULT[g])keys.push(doc(db,g,item.id));
  const existing=await Promise.all(keys.map(r=>tx.get(r)));if(existing.some(s=>s.exists()))throw Error('data exists');
  tx.set(doc(db,'settings','home'),{...DEFAULT.home,rev:1});
  tx.set(doc(db,'settings','contact'),{...DEFAULT.contact,rev:1});
  for(const g of groups)for(const [index,item] of DEFAULT[g].entries()){let {id,...fields}=item;tx.set(doc(db,g,id),{...fields,sort:DEFAULT[g].length-index,rev:1})}
  tx.set(marker,{seeded:true});
 });
 await assertSucceeds(seed());
 const read=await assertSucceeds(getDocs(query(collection(anon(),'members'),where('published','==',true),limit(100))));
 if(read.size!==DEFAULT.members.length)throw Error('seed count mismatch');
 await rejects(seed(),/already seeded/);
});

test('News CMS is separated from announcements, and article drafts stay private',async()=>{
 const pub=anon(),ed=editor();
 await assertSucceeds(getDoc(doc(pub,'news','published')));
 await assertFails(getDoc(doc(pub,'news','draft')));
 await assertSucceeds(getDocs(query(collection(pub,'news'),where('published','==',true),limit(100))));
 await assertFails(getDocs(query(collection(pub,'news'),limit(100))));
 await assertFails(setDoc(doc(pub,'news','illegal'),content()));
 await assertSucceeds(getDocs(query(collection(ed,'news'),limit(100))));
 await assertSucceeds(setDoc(doc(ed,'news','new'),{...content(false),image:'assets/goro-3.jpg'}));
 await assertFails(getDoc(doc(pub,'news','new')));
 await assertSucceeds(updateDoc(doc(ed,'news','new'),{published:true,rev:2}));
 await assertSucceeds(getDoc(doc(pub,'news','new')));
 await assertFails(getDoc(doc(ed,'admins','admin@example.com')));
});

test('Admin cannot touch another Admin or Super Admin even with a forged update',async()=>{
 await env.withSecurityRulesDisabled(ctx=>setDoc(doc(ctx.firestore(),'admins','admin2@example.com'),adminDoc('admin')));
 const db=admin();
 await assertFails(getDoc(doc(db,'admins','admin2@example.com')));
 await assertFails(updateDoc(doc(db,'admins','admin2@example.com'),{active:false,rev:2}));
 await assertFails(updateDoc(doc(db,'admins','admin2@example.com'),{role:'editor',rev:2}));
 await assertFails(setDoc(doc(db,'admins','fakeowner@example.com'),adminDoc('super_admin')));
 await assertSucceeds(updateDoc(doc(db,'admins','editor@example.com'),{active:false,rev:2}));
 await assertFails(setDoc(doc(editor(),'activities','revoked-write'),content()));
});

test('Four photo albums are supported for existing and new activity/gallery records only',async()=>{
 const db=editor(),publicDb=anon(),photos={image:'assets/a.jpg',image2:'assets/b.jpg',image3:'assets/c.jpg',image4:'assets/d.jpg'};
 const gallery={title:'Album program',published:true,sort:1,rev:1};
 await assertSucceeds(setDoc(doc(db,'gallery','single'),{...gallery,image:photos.image}));
 await assertSucceeds(setDoc(doc(db,'gallery','album'),{...gallery,...photos}));
 await assertSucceeds(setDoc(doc(db,'activities','four'),{...content(),...photos}));
 await assertSucceeds(getDoc(doc(publicDb,'gallery','album')));
 await assertSucceeds(getDoc(doc(publicDb,'activities','four')));
 await assertSucceeds(updateDoc(doc(db,'gallery','single'),{image2:photos.image2,rev:2}));
 await assertFails(setDoc(doc(db,'gallery','empty'),gallery));
 await assertFails(setDoc(doc(db,'gallery','hole'),{...gallery,image:photos.image,image3:photos.image3}));
 await assertFails(setDoc(doc(db,'gallery','five'),{...gallery,...photos,image5:'assets/e.jpg'}));
 await assertFails(setDoc(doc(db,'activities','too-big'),{...content(),...photos,image4:'x'.repeat(200001)}));
 await assertFails(setDoc(doc(db,'activities','wrong-type'),{...content(),image:'assets/a.jpg',image2:123}));
 await assertFails(setDoc(doc(db,'news','multi'),{...content(),...photos}));
 await assertFails(setDoc(doc(db,'notices','multi'),{...content(),...photos}));
 await assertFails(setDoc(doc(admin(),'members','multi'),{...member,image2:photos.image2}));
 await assertFails(setDoc(doc(publicDb,'gallery','illegal'),{...gallery,...photos}));
 await assertSucceeds(setDoc(doc(db,'gallery','private'),{...gallery,...photos,published:false}));
 await assertFails(getDoc(doc(publicDb,'gallery','private')));
});
