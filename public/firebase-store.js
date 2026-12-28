import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js';
import { getFirestore, collection, doc, getDocFromServer, getDocsFromServer, query, where, limit, runTransaction, onSnapshot } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';

const GROUPS=['news','notices','activities','members','gallery'];
const RECORD_LIMIT=100;
const roles=['super_admin','admin','editor'];
export const normalizeEmail=email=>String(email||'').trim().toLowerCase();
export function createBackend(config) {
  const app=initializeApp(config), auth=getAuth(app), db=getFirestore(app);
  const ref=(g,id)=>doc(db,g,id);
  const mapDoc=d=>({id:d.id,...d.data()});
  const groupDocs=snap=>snap.docs.map(mapDoc).sort((a,b)=>(b.sort||0)-(a.sort||0)||a.id.localeCompare(b.id));
  async function fetchOne(g,id){const snap=await getDocFromServer(ref(g,id));return snap.exists()?mapDoc(snap):null;}
  async function getRole(user){if(!user?.email||!user.emailVerified)return null;const data=await fetchOne('admins',normalizeEmail(user.email));return data?.active===true&&roles.includes(data.role)?data:null;}
  // Content access is enforced in Firestore Security Rules, not by this UI.
  async function list(g,admin=false,actorRole=null){
    if(!GROUPS.includes(g)&&g!=='admins') throw Error('Modul tidak sah.');
    const c=collection(db,g),q=g==='admins'&&actorRole==='admin'?query(c,where('role','==','editor'),limit(RECORD_LIMIT)):admin?query(c,limit(RECORD_LIMIT)):query(c,where('published','==',true),limit(RECORD_LIMIT));
    return groupDocs(await getDocsFromServer(q));
  }
  // Read current server revisions before writing. Concurrent edits cannot silently overwrite another AJK's changes.
  async function save(g,id,data,expectedRev=0){
    const r=ref(g,id);
    return runTransaction(db,async tx=>{
      const prev=await tx.get(r);
      if((prev.exists()?prev.data().rev:0)!==expectedRev) throw Error('Rekod telah berubah. Muat semula dan cuba lagi.');
      const {id:_,rev:__,...fields}=data;
      tx.set(r,{...fields,rev:expectedRev+1});
    });
  }
  async function remove(g,id,expectedRev){
    const r=ref(g,id);
    return runTransaction(db,async tx=>{
      const prev=await tx.get(r);
      if(!prev.exists()||prev.data().rev!==expectedRev) throw Error('Rekod telah berubah. Muat semula dahulu.');
      tx.delete(r);
    });
  }
  async function assignRole(email,role,active=true,expectedRev=0){
    const id=normalizeEmail(email);
    if(!/^[^@\s/]+@[^@\s/]+\.[^@\s/]+$/.test(id)||!['admin','editor'].includes(role))throw Error('Emel atau peranan tidak sah.');
    return save('admins',id,{role,active:!!active},expectedRev);
  }
  async function seed(defaults){
    return runTransaction(db,async tx=>{
      const marker=ref('settings','setup');
      if((await tx.get(marker)).exists())throw Error('Data awal telah diimport. Gunakan modul editor.');
      const keys=[['settings','home'],['settings','contact']];
      for(const g of GROUPS)for(const item of defaults[g])keys.push([g,item.id]);
      const existing=await Promise.all(keys.map(([g,id])=>tx.get(ref(g,id))));
      if(existing.some(s=>s.exists()))throw Error('Data sedia ada ditemui. Import dibatalkan supaya data tidak ditimpa.');
      tx.set(ref('settings','home'),{...defaults.home,rev:1});
      tx.set(ref('settings','contact'),{...defaults.contact,rev:1});
      for(const g of GROUPS) for(const [index,item] of defaults[g].entries()){
        const {id,...fields}=item;
        tx.set(ref(g,id),{...fields,sort:defaults[g].length-index,rev:1});
      }
      tx.set(marker,{seeded:true});
    });
  }
  function watchRole(user,onValue,onError){
    if(!user?.email||!user.emailVerified){onValue(null);return ()=>{}}
    return onSnapshot(ref('admins',normalizeEmail(user.email)),s=>{
      const data=s.exists()?mapDoc(s):null;
      onValue(data?.active===true&&roles.includes(data.role)?data:null);
    },onError);
  }
  return {
    login:()=>{const provider=new GoogleAuthProvider();provider.setCustomParameters({prompt:'select_account'});return signInWithPopup(auth,provider)},
    logout:()=>signOut(auth), onAuth:cb=>onAuthStateChanged(auth,cb),
    getRole,watchRole,fetchOne,list,save,remove,assignRole,seed
  };
}
