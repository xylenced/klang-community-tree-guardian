import {supabase as s} from './supabase';
export type Tree={tree_id:number;species:string;survey_zone:string;location_description:string;latitude:number;longitude:number;probable_age:number|null;size:string|null;planting_date:string|null;planted_by:string|null;adoption_status:string;adopted_by:string|null;notes:string|null;qr_code_payload:string|null;gbif_species_url:string|null};
export type Profile={user_id:string;full_name:string;email:string;role:string;loyalty_points:number};
export type Observation={observation_id:number;tree_id:number;observation_type:string;notes:string;observation_date:string;contributor_id:string};
export type Photo={photo_id:number;tree_id?:number;image_reference:string;uploaded_at:string;observation_id:number|null;uploaded_by:string};
export type FAQ={faq_id:number;question:string;answer:string};
function unwrap<T>(r:{data:T;error:{message:string}|null}):T{if(r.error)throw new Error(r.error.message);return r.data;}
async function uid(){const r=await s.auth.getUser();if(r.error||!r.data.user)throw new Error('Please sign in');return r.data.user.id;}
export const api={
 login: async (email: string, password: string) => {
  const { data, error } = await s.auth.signInWithPassword({
    email: email.trim(),
    password,
  });

  if (error) throw error;

  return data;
},
 register:async(full_name:string,email:string,password:string)=>unwrap(await s.auth.signUp({email:email.trim(),password,options:{data:{full_name}}})),
 logout:async()=>{const {error}=await s.auth.signOut();if(error)throw error;},
 profile:async()=>unwrap(await s.from('users').select('user_id,full_name,email,role,loyalty_points').eq('user_id',await uid()).single()) as Profile,
 trees:async()=>unwrap(await s.from('trees').select('*').order('tree_id')) as Tree[],
 tree:async(id:number)=>unwrap(await s.from('trees').select('*').eq('tree_id',id).single()) as Tree,
 observations:async(id?:number)=>{let q=s.from('observations').select('*').order('observation_date',{ascending:false}).order('observation_id',{ascending:false});if(id!==undefined)q=q.eq('tree_id',id);return unwrap(await q) as Observation[];},
 photos:async(id:number)=>unwrap(await s.from('photographs').select('photo_id,tree_id,image_reference,uploaded_at,observation_id,uploaded_by').eq('tree_id',id)) as Photo[],
 allTreePhotos:async()=>unwrap(await s.from('photographs').select('photo_id,tree_id,image_reference,uploaded_at,observation_id,uploaded_by').is('observation_id',null).order('uploaded_at',{ascending:false})) as Photo[],
 observe:async(id:number,type:string,notes:string,date:string)=>unwrap(await s.from('observations').insert({tree_id:id,contributor_id:await uid(),observation_type:type,notes,observation_date:date}).select().single()) as Observation,
 saveTree:async(fields:Partial<Tree>,id?:number)=>{const q=id===undefined?s.from('trees').insert({...fields,created_by:await uid()}):s.from('trees').update(fields).eq('tree_id',id);return unwrap(await q.select().single()) as Tree;},
 deleteTree:async(id:number)=>{const {data,error}=await s.from('trees').delete().eq('tree_id',id).select('tree_id');if(error)throw new Error(error.message);if(!data||data.length===0)throw new Error('Unable to delete tree record. Please ensure the Administrator DELETE policy is enabled in Supabase.');},
 faqs:async()=>unwrap(await s.from('faqs').select('faq_id,question,answer').order('display_order')) as FAQ[],
 photo:async(id:number,uri:string,mime:string,observationId?:number)=>{const user=await uid();const ext=mime==='image/png'?'png':mime==='image/webp'?'webp':'jpg';const path=`${user}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;const bytes=await (await fetch(uri)).arrayBuffer();unwrap(await s.storage.from('tree-photos').upload(path,bytes,{contentType:mime}));const url=s.storage.from('tree-photos').getPublicUrl(path).data.publicUrl;return unwrap(await s.from('photographs').insert({tree_id:id,observation_id:observationId??null,image_reference:url,uploaded_by:user}).select().single());}
};
