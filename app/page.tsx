"use client";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";

type Work = { id:string; title:string; description:string|null; file_path:string; file_name:string; mime_type:string; created_at:string; display_url?:string };
const db = () => supabase();
const isImage = (w:Work) => w.mime_type.startsWith("image/");
const isVideo = (w:Work) => w.mime_type.startsWith("video/");
const fmt = (n:number) => n < 1024*1024 ? `${(n/1024).toFixed(0)} КБ` : `${(n/1024/1024).toFixed(1)} МБ`;

export default function Home() {
  const [session,setSession] = useState<any>(null);
  const [email,setEmail] = useState(""); const [password,setPassword] = useState("");
  const [register,setRegister] = useState(false); const [name,setName] = useState("");
  const [works,setWorks] = useState<Work[]>([]); const [filter,setFilter] = useState("all");
  const [title,setTitle] = useState(""); const [description,setDescription] = useState("");
  const [file,setFile] = useState<File|null>(null); const [busy,setBusy] = useState(false);
  const [error,setError] = useState(""); const [notice,setNotice] = useState("");
  const [editing,setEditing] = useState<string|null>(null); const [profile,setProfile] = useState("");
  const [selected,setSelected] = useState<Work|null>(null);
  const [tab,setTab] = useState("works");

  useEffect(() => {
    const client = db();
    client.auth.getSession().then(({data}) => setSession(data.session));
    const {data:{subscription}} = client.auth.onAuthStateChange((_event,s) => setSession(s));
    return () => subscription.unsubscribe();
  }, []);
  useEffect(() => { if(session) { loadWorks(); setProfile(session.user.user_metadata?.display_name || ""); } else setWorks([]); }, [session]);
  async function loadWorks() {
    const {data,error} = await db().from("works").select("*").order("created_at",{ascending:false});
    if(error) setError(error.message); else {
      const rows = data || [];
      const withUrls = await Promise.all(rows.map(async (w:Work) => {
        const {data:link} = await db().storage.from("portfolio").createSignedUrl(w.file_path, 3600);
        return {...w, display_url: link?.signedUrl || ""};
      }));
      setWorks(withUrls);
    }
  }
  async function auth(e:React.FormEvent) {
    e.preventDefault(); setError(""); setBusy(true);
    const client=db();
    const result = register
      ? await client.auth.signUp({email,password,options:{data:{display_name:name}}})
      : await client.auth.signInWithPassword({email,password});
    setBusy(false);
    if(result.error) setError(result.error.message);
    else if(register && !result.data.session) setNotice("Проверь почту и подтверди регистрацию, затем войди.");
  }
  async function saveWork(e:React.FormEvent) {
    e.preventDefault(); setError(""); setNotice("");
    if(!title.trim()) return setError("Укажи название работы.");
    if(!editing && !file) return setError("Выбери файл.");
    if(file && file.size > 100*1024*1024) return setError("Максимальный размер файла — 100 МБ.");
    setBusy(true);
    try {
      let path = works.find(w=>w.id===editing)?.file_path;
      let fileName = works.find(w=>w.id===editing)?.file_name;
      let mime = works.find(w=>w.id===editing)?.mime_type;
      if(file) {
        const ext = file.name.split(".").pop()?.replace(/[^a-zA-Z0-9]/g,"") || "bin";
        path = `${session.user.id}/${crypto.randomUUID()}.${ext}`;
        const {error:uploadError} = await db().storage.from("portfolio").upload(path,file,{upsert:false,contentType:file.type || "application/octet-stream"});
        if(uploadError) throw uploadError;
        fileName=file.name; mime=file.type || "application/octet-stream";
      }
      const payload = {title:title.trim(),description:description.trim(),file_path:path,file_name:fileName,mime_type:mime,user_id:session.user.id};
      const result = editing
        ? await db().from("works").update(payload).eq("id",editing)
        : await db().from("works").insert(payload);
      if(result.error) throw result.error;
      setTitle("");setDescription("");setFile(null);setEditing(null);setNotice("Работа сохранена.");await loadWorks();
    } catch(e:any) { setError(e.message || "Не удалось сохранить файл."); }
    finally { setBusy(false); }
  }
  async function openWork(w:Work) {
    const {data,error} = await db().storage.from("portfolio").createSignedUrl(w.file_path,3600);
    if(error) {setError(error.message);return;}
    if(isImage(w)||isVideo(w)) setSelected({...w,file_path:data.signedUrl});
    else window.open(data.signedUrl,"_blank","noopener,noreferrer");
  }
  async function remove(w:Work) {
    if(!confirm(`Удалить «${w.title}»?`)) return;
    setError("");
    const storage = await db().storage.from("portfolio").remove([w.file_path]);
    if(storage.error) return setError(storage.error.message);
    const result=await db().from("works").delete().eq("id",w.id);
    if(result.error) setError(result.error.message); else {setSelected(null);await loadWorks();}
  }
  function edit(w:Work) { setEditing(w.id);setTitle(w.title);setDescription(w.description||"");setFile(null);setTab("works");window.scrollTo({top:0,behavior:"smooth"}); }
  async function saveProfile(e:React.FormEvent) {
    e.preventDefault();const {error}=await db().auth.updateUser({data:{display_name:profile}});
    setNotice(error?.message || "Профиль обновлён.");
  }
  const visible = useMemo(()=>works.filter(w=>filter==="all" || (filter==="image"?isImage(w):filter==="video"?isVideo(w):!isImage(w)&&!isVideo(w))),[works,filter]);
  if(!session) return <main className="authPage"><div className="authCard"><div className="brandMark">V</div><div className="brand">VYORA</div><p className="eyebrow">YOUR WORK. YOUR WORLD.</p><h1>{register?"Создай свой аккаунт":"Добро пожаловать"}</h1><p className="sub">Твоё личное пространство для творчества.</p><form onSubmit={auth} className="stack">
    {register && <input value={name} onChange={e=>setName(e.target.value)} placeholder="Имя или псевдоним" required maxLength={60}/>}
    <input type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="Электронная почта" required/>
    <input type="password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="Пароль (минимум 6 символов)" minLength={6} required/>
    <button className="primary" disabled={busy}>{busy?"Подожди…":register?"Зарегистрироваться":"Войти в VYORA"}</button>
  </form><p className="switch">{register?"Уже есть аккаунт?":"Ещё нет аккаунта?"} <button onClick={()=>{setRegister(!register);setError("");setNotice("");}}>{register?"Войти":"Регистрация"}</button></p><Messages error={error} notice={notice}/></div></main>;
  return <div className="shell">
    <header className="topbar"><div className="brandline"><span className="brandMark smallMark">V</span><span className="brand">VYORA</span></div><div className="topRight"><span className="userEmail">{session.user.email}</span><button className="ghost" onClick={()=>db().auth.signOut()}>Выйти ↗</button></div></header>
    <div className="layout"><aside className="sidebar"><span className="eyebrow">WORKSPACE</span><button className={tab==="works"?"nav active":"nav"} onClick={()=>setTab("works")}>▦　Мои работы</button><button className={tab==="profile"?"nav active":"nav"} onClick={()=>setTab("profile")}>◉　Профиль</button><div className="sideNote"><b>VYORA SPACE</b><p>Твоя история в каждом проекте.</p></div></aside>
    <main className="content">
      {tab==="works"?<>
        <div className="hero"><div><p className="eyebrow">ТВОЁ ТВОРЧЕСТВО</p><h1>Мои работы<span>.</span></h1><p className="sub">Все твои идеи и проекты в одном месте.</p></div><button className="primary addBtn" onClick={()=>{setEditing(null);setTitle("");setDescription("");setFile(null);document.getElementById("upload")?.scrollIntoView({behavior:"smooth"});}}>＋ Добавить работу</button></div>
        <div className="stats"><div className="stat"><span>Всего работ</span><b>{works.length}</b></div><div className="stat"><span>Медиа</span><b>{works.filter(w=>isImage(w)||isVideo(w)).length}</b></div><div className="stat"><span>Файлы</span><b>{works.filter(w=>!isImage(w)&&!isVideo(w)).length}</b></div></div>
        <section className="upload panel" id="upload"><div className="sectionHead"><div><p className="eyebrow">NEW PROJECT</p><h2>{editing?"Редактировать работу":"Добавить новую работу"}</h2></div></div>
          <form onSubmit={saveWork} className="uploadForm">
            <label className="drop"><input type="file" onChange={e=>setFile(e.target.files?.[0]||null)} accept="image/*,video/*,.pdf,.doc,.docx,.txt,.zip,.ppt,.pptx,.xls,.xlsx,.csv" /> <span className="uploadIcon">⇧</span><b>{file?file.name:"Нажми, чтобы выбрать файл"}</b><small>Фото, видео или документ · до 100 МБ</small></label>
            <div className="fields"><input value={title} onChange={e=>setTitle(e.target.value)} placeholder="Название работы" maxLength={90} required/><textarea value={description} onChange={e=>setDescription(e.target.value)} placeholder="Описание: расскажи об этой работе…" maxLength={1000} rows={3}/><div className="formActions"><button className="primary" disabled={busy}>{busy?"Загрузка…":editing?"Сохранить изменения":"Опубликовать работу"}</button>{editing&&<button type="button" className="ghost" onClick={()=>{setEditing(null);setTitle("");setDescription("");setFile(null);}}>Отмена</button>}</div></div>
          </form>
        </section>
        <div className="listHead"><div><p className="eyebrow">YOUR COLLECTION</p><h2>Галерея проектов</h2></div><div className="filters">{[["all","Все"],["image","Фото"],["video","Видео"],["file","Файлы"]].map(([v,l])=><button key={v} onClick={()=>setFilter(v)} className={filter===v?"filter selected":"filter"}>{l}</button>)}</div></div>
        {visible.length===0?<div className="empty panel"><div>✧</div><h3>{works.length?"В этой категории пока пусто":"Здесь начинается твоя история"}</h3><p>Добавь первую фотографию, видео или документ.</p></div>:<div className="grid">{visible.map(w=><article className="workCard" key={w.id}><button className="thumb" onClick={()=>openWork(w)}>{isImage(w)?<img src={w.display_url} alt={w.title}/>:isVideo(w)?<div className="fileVisual"><span>▶</span><small>ВИДЕО</small></div>:<div className="fileVisual"><span>▤</span><small>{w.file_name.split(".").pop()?.toUpperCase()||"ФАЙЛ"}</small></div>}</button><div className="workInfo"><div className="workType">{isImage(w)?"ФОТО":isVideo(w)?"ВИДЕО":"ФАЙЛ"}</div><h3>{w.title}</h3><p>{w.description||"Без описания"}</p><div className="cardActions"><button onClick={()=>openWork(w)}>Открыть ↗</button><button onClick={()=>edit(w)}>Изменить</button><button className="delete" onClick={()=>remove(w)}>Удалить</button></div></div></article>)}</div>}
      </>:<section className="panel profilePanel"><p className="eyebrow">PERSONAL PROFILE</p><h1>Обо мне<span>.</span></h1><form onSubmit={saveProfile} className="stack"><label>Имя или псевдоним<input value={profile} onChange={e=>setProfile(e.target.value)} maxLength={60} placeholder="Как тебя называть?"/></label><button className="primary">Сохранить профиль</button></form></section>}
      <Messages error={error} notice={notice}/>
      <footer>VYORA <span>— YOUR WORK. YOUR WORLD.</span></footer>
    </main></div>
    {selected&&<div className="viewer" onClick={()=>setSelected(null)}><div className="viewerInner" onClick={e=>e.stopPropagation()}><button className="close" onClick={()=>setSelected(null)}>✕</button><h2>{selected.title}</h2>{isImage(selected)?<img src={selected.file_path} alt={selected.title}/>:<video src={selected.file_path} controls autoPlay/>}<p>{selected.description}</p></div></div>}
  </div>;
}
function Messages({error,notice}:{error:string;notice:string}) { return <>{error&&<p className="message error">{error}</p>}{notice&&<p className="message success">{notice}</p>}</>; }
