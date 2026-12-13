'use client';
import { useMemo, useState } from 'react';

type Category={id:string;name:unknown;scope:'platform'|'store'};
type Row={name:string;price:string;stock_quantity:string;barcode:string;sku:string;description:string;category:string;cost:string;brand:string;unit:string;row_number:number;warnings:string[];duplicate:boolean;existing:boolean;selected:boolean;category_id:string;vendor_product_category_id:string;imported:boolean};
const PREVIEW_PAGE_SIZE=100;
const COMMIT_BATCH_SIZE=500;

function label(value:unknown){
  if(value&&typeof value==='object'){
    const localized=value as Record<string,unknown>;
    return String(localized.ar??localized.en??'');
  }
  return String(value??'');
}

export function ProductPdfImport({categories,history=[]}:{categories:Category[];history?:{id:string;source_name:string;imported_count:number;skipped_count:number;updated_count:number;created_at:string}[]}){
  const [rows,setRows]=useState<Row[]>([]);
  const [fileName,setFileName]=useState('');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [message,setMessage]=useState('');
  const [mode,setMode]=useState<'skip'|'update'>('skip');
  const [page,setPage]=useState(0);
  const stats=useMemo(()=>rows.reduce((result,row)=>{
    result.all++;
    if(row.imported)return result;
    if(row.name.trim()&&Number.isFinite(Number(row.price))&&Number(row.price)>0&&/^\d+$/.test(row.stock_quantity)&&(row.category_id||row.vendor_product_category_id))result.valid++;
    else result.review++;
    if(row.duplicate)result.duplicates++;
    if(row.existing)result.existing++;
    if(row.selected)result.selected++;
    return result;
  },{all:0,valid:0,review:0,duplicates:0,existing:0,selected:0}),[rows]);
  const pageCount=Math.ceil(rows.length/PREVIEW_PAGE_SIZE);
  const pageRows=rows.slice(page*PREVIEW_PAGE_SIZE,(page+1)*PREVIEW_PAGE_SIZE);

  async function upload(file?:File){
    if(!file)return;
    setError('');
    setMessage('');
    setRows([]);
    setPage(0);
    setBusy(true);
    try{
      const form=new FormData();
      form.set('file',file);
      const response=await fetch('/api/merchant/products/import/preview',{method:'POST',body:form});
      const data=await response.json();
      if(!response.ok)throw new Error(data.error||'تعذر تحليل الملف.');
      const categoriesByName=new Map<string,Category[]>();
      categories.forEach((category)=>{
        const key=label(category.name).trim().toLocaleLowerCase();
        const matches=categoriesByName.get(key)??[];
        matches.push(category);
        categoriesByName.set(key,matches);
      });
      setFileName(data.fileName);
      setRows((data.rows as Omit<Row,'selected'|'category_id'|'vendor_product_category_id'|'imported'>[]).map((row)=>{
        const matches=categoriesByName.get(row.category.trim().toLocaleLowerCase())??[];
        const category=matches.length===1?matches[0]:undefined;
        return {...row,selected:true,category_id:category?.scope==='platform'?category.id:'',vendor_product_category_id:category?.scope==='store'?category.id:'',imported:false};
      }));
    }catch(cause){
      setError(cause instanceof Error?cause.message:'تعذر تحليل الملف.');
    }finally{
      setBusy(false);
    }
  }

  function update(index:number,key:keyof Row,value:string|boolean){
    setRows((current)=>{
      const updated=current.map((row,rowIndex)=>rowIndex===index?{...row,[key]:value}:row);
      if(key!=='barcode'&&key!=='sku')return updated;
      updated[index]={...updated[index],existing:false};
      const owners=new Map<string,number>();
      const duplicates=new Set<number>();
      updated.forEach((row,rowIndex)=>{
        for(const code of [row.barcode?`b:${row.barcode}`:'',row.sku?`s:${row.sku}`:''].filter(Boolean)){
          const owner=owners.get(code);
          if(owner!==undefined){duplicates.add(owner);duplicates.add(rowIndex);}
          else owners.set(code,rowIndex);
        }
      });
      return updated.map((row,rowIndex)=>({...row,duplicate:duplicates.has(rowIndex)}));
    });
  }

  async function commit(){
    const selected=rows.map((row,index)=>({row,index})).filter(({row})=>row.selected&&!row.imported);
    if(!selected.length)return;
    if(selected.some(({row})=>!row.name.trim()||!Number.isFinite(Number(row.price))||Number(row.price)<=0||!/^\d+$/.test(row.stock_quantity)||(!row.category_id&&!row.vendor_product_category_id))){
      setError('صحح الصفوف المحددة واختر تصنيفاً لكل منتج قبل الحفظ.');
      return;
    }
    if(selected.some(({row})=>row.duplicate)){
      setError('ألغِ تحديد الصفوف المكررة قبل الحفظ حتى لا تختلط نتائج الاستيراد.');
      return;
    }

    setBusy(true);
    setError('');
    setMessage('');
    const batchCount=Math.ceil(selected.length/COMMIT_BATCH_SIZE);
    let imported=0;
    let skipped=0;
    let updated=0;
    for(let offset=0;offset<selected.length;offset+=COMMIT_BATCH_SIZE){
      const batch=selected.slice(offset,offset+COMMIT_BATCH_SIZE);
      const batchNumber=Math.floor(offset/COMMIT_BATCH_SIZE)+1;
      try{
        const response=await fetch('/api/merchant/products/import/commit',{
          method:'POST',
          headers:{'Content-Type':'application/json'},
          body:JSON.stringify({
            fileName:`${fileName} (${batchNumber}/${batchCount})`,
            mode,
            rows:batch.map(({row})=>row),
          }),
        });
        const result=await response.json();
        if(!response.ok)throw new Error(result.error||'تعذر حفظ المنتجات.');
        imported+=Number(result.imported_count)||0;
        skipped+=Number(result.skipped_count)||0;
        updated+=Number(result.updated_count)||0;
        const completedIndexes=new Set(batch.map(({index})=>index));
        setRows((current)=>current.map((row,index)=>completedIndexes.has(index)?{...row,selected:false,imported:true}:row));
        setMessage(`جارٍ الحفظ: اكتملت الدفعة ${batchNumber} من ${batchCount} · ${imported} جديد · ${updated} محدّث · ${skipped} متخطى.`);
      }catch(cause){
        const confirmed=imported+updated+skipped;
        const detail=cause instanceof Error?cause.message:'تعذر حفظ المنتجات.';
        setError(`توقف الاستيراد بعد تأكيد ${confirmed} منتجاً. تعذر إكمال الدفعة ${batchNumber} من ${batchCount}: ${detail} تحقق من سجل الاستيراد قبل إعادة المحاولة.`);
        setBusy(false);
        return;
      }
    }
    setMessage(`اكتمل الاستيراد: ${imported} جديد، ${updated} محدّث، ${skipped} متخطى.`);
    setRows([]);
    setPage(0);
    setBusy(false);
  }

  return <section className="mt-6 rounded-2xl border border-[var(--line)] bg-white p-4" dir="rtl">
    <h2 className="text-lg font-black">استيراد المنتجات من ملف PDF</h2>
    <p className="mt-1 text-sm text-[var(--muted)]">يدعم ملفات PDF النصية والممسوحة ضوئياً حتى 10 ميجابايت. تتم قراءة الصور عبر OCR بحد أقصى 20 صفحة ممسوحة في الملف؛ راجع الصفوف قبل الحفظ.</p>
    <label className="mt-4 flex min-h-24 cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-[var(--line)] p-4 text-center text-sm font-bold">
      {busy?'جارٍ التحليل أو الحفظ…':'اسحب ملف PDF إلى هنا أو اختر ملفاً'}
      <input type="file" accept="application/pdf,.pdf" className="mt-2 max-w-full text-xs" disabled={busy} onChange={(event)=>void upload(event.target.files?.[0])}/>
    </label>
    {error?<p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>:null}
    {message?<p role="status" className="mt-3 rounded-xl bg-green-50 p-3 text-sm">{message}</p>:null}
    {rows.length>0?<>
      <div className="mt-4 grid grid-cols-2 gap-2 text-sm sm:grid-cols-6">
        <span>مكتشفة: {stats.all}</span><span>صالحة: {stats.valid}</span><span>تحتاج مراجعة: {stats.review}</span><span>مكررة داخل الملف: {stats.duplicates}</span><span>موجودة مسبقاً: {stats.existing}</span><span>مختارة: {stats.selected}</span>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
        <label><input type="radio" checked={mode==='skip'} onChange={()=>setMode('skip')}/> تخطي الموجود</label>
        <label><input type="radio" checked={mode==='update'} onChange={()=>setMode('update')}/> تحديث الموجود بعد موافقتي</label>
        <button type="button" className="underline" onClick={()=>setRows((current)=>current.map((row)=>row.imported?row:{...row,selected:true}))}>تحديد الكل</button>
        <button type="button" className="underline" onClick={()=>setRows((current)=>current.map((row)=>({...row,selected:false})))}>إلغاء التحديد</button>
        <button type="button" className="underline" disabled={busy} onClick={()=>{setRows([]);setPage(0);}}>إلغاء المعاينة</button>
      </div>
      <div className="mt-3 overflow-x-auto rounded-xl border border-[var(--line)]">
        <table className="min-w-[1050px] w-full text-right text-xs">
          <thead className="bg-[var(--surface)]"><tr>{['استيراد','المنتج','السعر','الكمية','الباركود','SKU','التكلفة','العلامة','الوحدة','التصنيف','الوصف','الحالة'].map((heading)=><th key={heading} className="p-2">{heading}</th>)}</tr></thead>
          <tbody>{pageRows.map((row,pageIndex)=>{
            const index=page*PREVIEW_PAGE_SIZE+pageIndex;
            return <tr key={`${row.row_number}-${index}`} className="border-t">
              <td className="p-2"><input type="checkbox" checked={row.selected} disabled={row.imported} onChange={(event)=>update(index,'selected',event.target.checked)}/></td>
              {(['name','price','stock_quantity','barcode','sku','cost','brand','unit'] as const).map((key)=><td className="p-2" key={key}><input aria-label={`${key} ${row.row_number}`} className="w-28 rounded border p-1" value={row[key]} disabled={row.imported} onChange={(event)=>update(index,key,event.target.value)}/></td>)}
              <td className="p-2"><select aria-label={`التصنيف ${row.row_number}`} className="w-40 rounded border p-1" value={row.category_id?`p:${row.category_id}`:row.vendor_product_category_id?`v:${row.vendor_product_category_id}`:''} disabled={row.imported} onChange={(event)=>{const [scope,id]=event.target.value.split(':');update(index,'category_id',scope==='p'?id:'');update(index,'vendor_product_category_id',scope==='v'?id:'');}}><option value="">اختر تصنيفاً</option>{categories.map((category)=><option key={`${category.scope}:${category.id}`} value={`${category.scope==='platform'?'p':'v'}:${category.id}`}>{label(category.name)}</option>)}</select></td>
              <td className="p-2"><input aria-label={`الوصف ${row.row_number}`} className="w-48 rounded border p-1" value={row.description} disabled={row.imported} onChange={(event)=>update(index,'description',event.target.value)}/></td>
              <td className="p-2">{row.imported?<span className="text-green-700">تمت معالجته</span>:row.duplicate?<span className="text-amber-700">مكرر داخل الملف</span>:row.existing?<span className="text-amber-700">موجود مسبقاً — سيُتخطى أو يُحدّث</span>:row.name.trim()&&Number(row.price)>0&&/^\d+$/.test(row.stock_quantity)&&(row.category_id||row.vendor_product_category_id)?<span className="text-green-700">صالح</span>:<span className="text-red-700">مراجعة الحقول المطلوبة</span>}</td>
            </tr>;
          })}</tbody>
        </table>
      </div>
      <div className="mt-3 flex items-center justify-between text-sm">
        <button type="button" disabled={page===0} className="rounded-lg border px-3 py-2 disabled:opacity-50" onClick={()=>setPage((current)=>Math.max(0,current-1))}>السابق</button>
        <span>{page+1} / {pageCount}</span>
        <button type="button" disabled={page+1>=pageCount} className="rounded-lg border px-3 py-2 disabled:opacity-50" onClick={()=>setPage((current)=>Math.min(pageCount-1,current+1))}>التالي</button>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <button disabled={busy||!stats.selected} onClick={()=>void commit()} className="rounded-xl bg-[var(--brand-orange)] px-4 py-3 text-sm font-bold text-white disabled:opacity-50">اعتماد {stats.selected} منتجاً</button>
        <span className="self-center text-xs text-[var(--muted)]">تُراجع البيانات والتصنيفات قبل الحفظ، وتُحفظ كل دفعة في معاملة مستقلة.</span>
      </div>
    </>:null}
    <h3 className="mt-6 text-sm font-extrabold">سجل عمليات الاستيراد</h3>
    {history.length?<div className="mt-2 grid gap-2">{history.map((job)=><p key={job.id} className="rounded-lg bg-[var(--surface)] p-2 text-xs">{job.source_name} · {new Date(job.created_at).toLocaleString('ar')} · أضيف {job.imported_count} · تم تخطي {job.skipped_count} · حُدث {job.updated_count}</p>)}</div>:<p className="mt-2 text-xs text-[var(--muted)]">لا توجد عمليات سابقة.</p>}
  </section>;
}
