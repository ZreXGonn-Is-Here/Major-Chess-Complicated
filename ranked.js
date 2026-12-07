import { auth, db, guestLogin } from "./firebase-config.js";
import { ref, get, set, onValue, remove, runTransaction } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-database.js";
import { RANKED_CLASSES, clampElo, getRankLabel, getRankedClass } from "./ranked-config.js";
const $=id=>document.getElementById(id);
let profile=null, queueRef=null, queueUnsub=null, searching=false;
function message(text){$("rankMessage").textContent=text;}
function drawClasses(){
 $("classList").innerHTML="";
 for(const c of RANKED_CLASSES){const row=document.createElement("div");row.className="class-row";row.innerHTML=`<span>${c.name}</span><b>${c.min}–${c.max}</b>`;$("classList").append(row);}
}
function render(){
 const elo=clampElo(profile?.elo??200), cls=getRankedClass(elo);
 $("rankElo").textContent=elo;$("rankTitle").textContent=getRankLabel(elo);$("rankClass").textContent=`${cls.name} · ${cls.min}–${cls.max}`;
}
async function init(){
 if(!auth.currentUser) await guestLogin();
 const user=auth.currentUser;
 if(user && !user.isAnonymous){const snap=await get(ref(db,`users/${user.uid}`));profile=snap.val()||{};}
 else {profile={username:localStorage.getItem("majorChessGuestName")||"Guest Player",elo:200};}
 render();
}
async function stopSearch(){
 if(queueUnsub){queueUnsub();queueUnsub=null;}
 if(queueRef){await remove(queueRef).catch(()=>{});queueRef=null;}
 searching=false;$("findMatch").textContent="FIND RANKED MATCH";
}
$("findMatch").addEventListener("click",async()=>{
 if(searching){await stopSearch();message("Pencarian dibatalkan.");return;}
 try{
  await init();
  const user=auth.currentUser;
  if(!user || user.isAnonymous){message("Ranked membutuhkan akun permanen. Login Google dari profil di main menu dulu.");return;}
  const elo=clampElo(profile?.elo??200), cls=getRankedClass(elo), control=$("timeControl").value;
  const slot=ref(db,`rankedQueue/${cls.id}/${control.replace(/[^a-zA-Z0-9]/g,"_")}`);
  queueRef=slot;
  const myPlayer={uid:user.uid,username:profile.username||user.displayName||"Player",elo};
  const result=await runTransaction(slot,current=>{
    const now=Date.now();
    if(!current || !current.waiting || now-Number(current.waiting.createdAt||0)>120000 || current.waiting.uid===user.uid){
      return {waiting:{...myPlayer,createdAt:now},status:"waiting"};
    }
    return {status:"paired",match:{classId:cls.id,timeControl:control,players:[current.waiting,myPlayer],createdAt:now}};
  });
  if(!result.committed) throw new Error("Queue transaction tidak tersimpan.");
  if(result.snapshot.val()?.status==="paired"){
    message("Pasangan ditemukan. Papan dan pencatatan hasil Ranked masih perlu diintegrasikan ke game online.");
    queueRef=null;
    return;
  }
  searching=true;$("findMatch").textContent="CANCEL SEARCH";
  message(`Mencari lawan ${cls.name} untuk ${control}…`);
  queueUnsub=onValue(slot,s=>{
    const data=s.val();
    if(data?.status==="paired" && data.match?.players?.some(p=>p.uid===user.uid)){
      message("Lawan ditemukan. Papan dan pencatatan hasil Ranked masih perlu diintegrasikan ke game online.");
      searching=false;$("findMatch").textContent="FIND RANKED MATCH";
      if(queueUnsub){queueUnsub();queueUnsub=null;}
      queueRef=null;
    }
  });
 }catch(e){message("Ranked error: "+e.message);}
});
window.addEventListener("pagehide",()=>{if(queueRef) remove(queueRef).catch(()=>{});});
drawClasses();init().catch(e=>message(e.message));
