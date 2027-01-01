import {useEffect,useRef,useState} from 'react';
import {ArrowLeft,Download,FileText,MessageSquare,RefreshCw,Search} from 'lucide-react';
import api from '../../../api/client';

const inbox='/admin/callmaker-inbox';
const shortDate=new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
const timeLabel=value=>shortDate.format(new Date(value));
const statusLabel=value=>value?.replaceAll('_',' ');
const attachmentLabel={audio:'Voice note',image:'Photo',document:'Document'};
const threadPath=phone=>`${inbox}/threads/${encodeURIComponent(phone)}`;
const emptyList={threads:[],page:0,hasMore:false};
const emptyThread={thread:null,messages:[],next:null,olderLoaded:false};

function mergeMessages(older,newer){
  const byId=new Map([...older,...newer].map(message=>[message._id,message]));
  return [...byId.values()].sort((a,b)=>a.sentAt.localeCompare(b.sentAt) ||
    (a._id===b._id?0:a._id<b._id?-1:1));
}

function Attachment({phone,message}){
  const [url,setUrl]=useState('');
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState('');
  const request=useRef(null);
  useEffect(()=>()=>{if(url)URL.revokeObjectURL(url);},[url]);
  useEffect(()=>()=>request.current?.abort(),[]);
  const available=Boolean(message.attachmentMime);
  const label=attachmentLabel[message.type];
  if(!label)return null;

  async function open(){
    const controller=new AbortController();
    request.current=controller;
    setLoading(true);
    setError('');
    try{
      const id=encodeURIComponent(message._id);
      const {data}=await api.get(`${threadPath(phone)}/messages/${id}/attachment`,{responseType:'blob',signal:controller.signal});
      const objectUrl=URL.createObjectURL(data);
      if(message.type==='document'){
        const link=document.createElement('a');
        link.href=objectUrl;
        link.download=message.filename || 'Callmaker document.pdf';
        link.click();
        window.setTimeout(()=>URL.revokeObjectURL(objectUrl),1000);
      }else setUrl(objectUrl);
    }catch{
      if(!controller.signal.aborted)setError('Could not open this attachment.');
    }finally{
      if(!controller.signal.aborted)setLoading(false);
    }
  }

  if(url && message.type==='audio')return <audio aria-label="Callmaker voice note" controls preload="metadata" src={url} className="my-1 max-w-full"/>;
  if(url && message.type==='image')return <img src={url} alt="Customer attachment" className="my-1 max-h-80 max-w-full rounded-lg object-contain"/>;
  return <>
    <button type="button" onClick={open} disabled={!available || loading}
      className="flex items-center gap-2 text-sm font-medium text-[#234c25] underline underline-offset-4 disabled:text-slate-500 disabled:no-underline">
      <Download size={15} aria-hidden="true"/>
      {loading?'Opening…':message.filename || label}
      {!available && <span className="font-normal">(preview unavailable)</span>}
    </button>
    {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
  </>;
}

export default function CallmakerInbox({onOpenQuote}){
  const [search,setSearch]=useState('');
  const [query,setQuery]=useState('');
  const [list,setList]=useState(emptyList);
  const [phone,setPhone]=useState('');
  const [detail,setDetail]=useState(emptyThread);
  const [listLoading,setListLoading]=useState(true);
  const [threadLoading,setThreadLoading]=useState(false);
  const [listError,setListError]=useState('');
  const [threadError,setThreadError]=useState('');
  const [refresh,setRefresh]=useState(0);
  const history=useRef(null);
  const scrollToLatest=useRef(false);
  const activeQuery=useRef(query);

  useEffect(()=>{
    const timer=window.setTimeout(()=>setQuery(search.trim()),250);
    return ()=>window.clearTimeout(timer);
  },[search]);

  useEffect(()=>{
    activeQuery.current=query;
    const controller=new AbortController();
    let pending=false;
    const load=async()=>{
      if(pending || controller.signal.aborted)return;
      pending=true;
      try{
        const {data}=await api.get(`${inbox}/threads`,{params:{q:query},signal:controller.signal});
        setList(current=>{
          if(current.page===0)return {...data,page:0};
          const threads=[...new Map([...current.threads,...data.threads].map(item=>[item._id,item])).values()];
          threads.sort((a,b)=>b.lastAt.localeCompare(a.lastAt)||a._id.localeCompare(b._id));
          return {...current,threads};
        });
        setListError('');
      }catch{
        if(!controller.signal.aborted)setListError('Could not load conversations. Sign in with an active Sayrab admin account if prompted.');
      }finally{
        pending=false;
        if(!controller.signal.aborted)setListLoading(false);
      }
    };
    setList(emptyList);
    setListLoading(true);
    void load();
    const timer=window.setInterval(()=>{if(!document.hidden)void load();},15000);
    return ()=>{controller.abort();window.clearInterval(timer);};
  },[query,refresh]);

  useEffect(()=>{
    const controller=new AbortController();
    const load=async()=>{
      try{
        const {data}=await api.get(threadPath(phone),{signal:controller.signal});
        const pane=history.current;
        if(pane && pane.scrollHeight-pane.scrollTop-pane.clientHeight<90)scrollToLatest.current=true;
        setDetail(current=>current.thread?{...data,messages:mergeMessages(current.messages,data.messages),
          next:current.olderLoaded?current.next:data.next,olderLoaded:current.olderLoaded}:data);
        setThreadError('');
      }catch{
        if(!controller.signal.aborted)setThreadError('Could not load this conversation.');
      }finally{
        if(!controller.signal.aborted)setThreadLoading(false);
      }
    };
    if(!phone)return ()=>controller.abort();
    void load();
    const timer=window.setInterval(()=>{if(!document.hidden)void load();},15000);
    return ()=>{controller.abort();window.clearInterval(timer);};
  },[phone,refresh]);

  useEffect(()=>{
    if(scrollToLatest.current && history.current){
      history.current.scrollTop=history.current.scrollHeight;
      scrollToLatest.current=false;
    }
  },[detail.messages]);

  function selectPhone(nextPhone){
    if(nextPhone===phone)return;
    setPhone(nextPhone);
    setDetail(emptyThread);
    setThreadError('');
    setThreadLoading(Boolean(nextPhone));
    scrollToLatest.current=true;
  }

  async function moreThreads(){
    const page=list.page+1;
    try{
      setListLoading(true);
      const {data}=await api.get(`${inbox}/threads`,{params:{q:query,page}});
      if(activeQuery.current===query)
        setList(current=>({...data,page,threads:[...new Map([...current.threads,...data.threads].map(item=>[item._id,item])).values()]}));
    }catch{setListError('Could not load more conversations.');}
    finally{setListLoading(false);}
  }

  async function olderMessages(){
    try{
      setThreadLoading(true);
      const {data}=await api.get(threadPath(phone),{params:{before:detail.next}});
      setDetail(current=>current.thread?._id===phone?{...current,messages:mergeMessages(data.messages,current.messages),next:data.next,olderLoaded:true}:current);
    }catch{setThreadError('Could not load older messages.');}
    finally{setThreadLoading(false);}
  }

  const quote=detail.thread?.quote;
  return <section className="overflow-hidden rounded-2xl border border-[#e5e9e3] bg-white shadow-sm">
    <div className="flex items-center justify-between border-b border-[#e5e9e3] px-5 py-4">
      <div>
        <h2 className="font-semibold text-[#172033]">WhatsApp conversations</h2>
        <p className="text-sm text-[#526276]">Read-only history from Callmaker.</p>
      </div>
      <button type="button" onClick={()=>setRefresh(value=>value+1)}
        className="flex items-center gap-2 rounded-lg border border-[#d4ded0] px-3 py-2 text-sm text-[#24482a] hover:bg-[#f7f9f5]">
        <RefreshCw size={16} aria-hidden="true"/> Refresh
      </button>
    </div>
    <div className="grid min-h-[28rem] md:grid-cols-[minmax(14rem,19rem)_1fr]">
      <aside className={`${phone?'hidden md:flex':'flex'} min-w-0 flex-col border-[#e5e9e3] md:border-r`}>
        <label className="m-3 flex items-center gap-2 rounded-lg border border-[#d4ded0] px-3 focus-within:ring-2 focus-within:ring-[#367c35]">
          <Search size={16} className="shrink-0 text-[#526276]" aria-hidden="true"/>
          <span className="sr-only">Search by name or phone</span>
          <input value={search} onChange={event=>setSearch(event.target.value)}
            placeholder="Search by name or phone" className="w-full min-w-0 py-2 text-sm outline-none"/>
        </label>
        {listError && <p className="px-4 py-2 text-sm text-red-800" role="alert">{listError}</p>}
        <ul className="max-h-[34rem] overflow-y-auto">
          {list.threads.map(thread=><li key={thread._id}>
            <button type="button" onClick={()=>selectPhone(thread._id)} aria-pressed={phone===thread._id}
              className={`w-full border-b border-[#edf1eb] px-4 py-3 text-left hover:bg-[#f7f9f5] ${phone===thread._id?'bg-[#eaf3e4]':''}`}>
              <span className="flex items-baseline justify-between gap-2">
                <span className="truncate font-semibold text-[#172033]">{thread.name || '+'+thread._id}</span>
                <time className="shrink-0 text-[11px] text-[#526276]" dateTime={thread.lastAt}>{timeLabel(thread.lastAt)}</time>
              </span>
              {thread.name && <span className="block text-xs text-[#526276]">+{thread._id}</span>}
              <span className="block truncate text-sm text-[#526276]">
                {thread.lastDirection==='out'?'Callmaker: ':''}{thread.lastText || attachmentLabel[thread.lastType] || ''}
              </span>
              {thread.quote && <span className="text-xs capitalize text-[#367c35]">Quote {statusLabel(thread.quote.status)}</span>}
            </button>
          </li>)}
        </ul>
        {!list.threads.length && !listError && <p role="status" className="px-4 py-3 text-sm text-[#526276]">
          {listLoading?'Loading conversations…':query?'No matches.':'New Callmaker conversations will appear here.'}
        </p>}
        {list.hasMore && <button type="button" disabled={listLoading} onClick={moreThreads}
          className="m-3 rounded-lg border border-[#d4ded0] px-3 py-2 text-sm text-[#24482a]">More conversations</button>}
      </aside>
      <div className={`${phone?'flex':'hidden md:flex'} min-w-0 flex-col bg-[#fafbf9]`}>
        {phone ? <>
          <div className="flex items-start justify-between gap-3 border-b border-[#e5e9e3] bg-white p-4">
            <div className="flex min-w-0 items-start gap-3">
              <button type="button" onClick={()=>selectPhone('')} aria-label="Back to conversations"
                className="rounded p-1 text-[#367c35] hover:bg-[#edf3e8] md:hidden"><ArrowLeft size={20}/></button>
              <div className="min-w-0">
                <h3 className="truncate font-semibold text-[#172033]">{detail.thread?.name || '+'+phone}</h3>
                {detail.thread?.name && <p className="text-sm text-[#526276]">+{phone}</p>}
              </div>
            </div>
            {quote && <div className="shrink-0">
              {quote.projectId ? <button type="button" onClick={()=>onOpenQuote(quote.projectId)}
                className="flex items-center gap-1 rounded-lg border border-[#d4ded0] px-3 py-2 text-sm text-[#24482a] hover:bg-[#f7f9f5]">
                <FileText size={16} aria-hidden="true"/> Open quotation
              </button> : <span className="text-sm capitalize text-[#367c35]">Quote {statusLabel(quote.status)}</span>}
            </div>}
          </div>
          <div ref={history} className="h-[31rem] overflow-y-auto px-4 py-5 md:px-6">
            {threadError && <p role="alert" className="mb-3 text-sm text-red-800">{threadError}</p>}
            {threadLoading && !detail.messages.length && <p role="status" className="text-sm text-[#526276]">Loading messages…</p>}
            {detail.next && <button type="button" onClick={olderMessages} disabled={threadLoading}
              className="mx-auto mb-4 block rounded-lg border border-[#d4ded0] bg-white px-3 py-2 text-sm text-[#24482a]">Load older messages</button>}
            <ol className="space-y-4">
              {detail.messages.map(message=><li key={message._id} className={`flex ${message.direction==='out'?'justify-end':''}`}>
                <div className={`max-w-[90%] rounded-2xl px-4 py-3 md:max-w-[80%] ${message.direction==='out'?'bg-[#e8f2df]':'border border-[#e5e9e3] bg-white'}`}>
                  <div className="mb-1 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-xs text-[#526276]">
                    <span className="font-semibold">{message.direction==='out'?'Callmaker':'Customer'}</span>
                    <time dateTime={message.sentAt}>{timeLabel(message.sentAt)}</time>
                  </div>
                  {message.text && <p className="whitespace-pre-wrap [overflow-wrap:anywhere] text-sm leading-relaxed text-[#172033]">{message.text}</p>}
                  <Attachment phone={phone} message={message}/>
                </div>
              </li>)}
            </ol>
          </div>
        </> : <div className="m-auto p-8 text-center text-[#526276]">
          <MessageSquare size={26} className="mx-auto mb-3 text-[#367c35]" aria-hidden="true"/>
          <p>Select a conversation to view its messages.</p>
        </div>}
      </div>
    </div>
  </section>;
}
