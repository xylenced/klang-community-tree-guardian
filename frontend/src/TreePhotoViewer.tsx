import React,{useState,useRef,useEffect} from 'react';
import {Image,Modal,Pressable,Text,View,ScrollView,StyleSheet,ActivityIndicator} from 'react-native';
import type {Photo} from './api';
function Preview({photo,width,onOpen}:{photo:Photo;width:number;onOpen:(p:Photo)=>void}){
 const [failed,setFailed]=useState(false),[retry,setRetry]=useState(0);
 return <Pressable accessibilityRole="imagebutton" accessibilityLabel="Open full tree photo" onPress={()=>onOpen(photo)} style={[s.preview,{width,height:Math.max(180,width*0.65)}]}>{failed?<View style={s.empty}><Text style={s.muted}>Photo could not load</Text><Pressable accessibilityRole="button" onPress={e=>{e.stopPropagation();setFailed(false);setRetry(x=>x+1)}}><Text style={s.action}>Try again</Text></Pressable></View>:<Image key={retry} source={{uri:photo.image_reference}} style={s.image} resizeMode="cover" onError={()=>setFailed(true)}/>}</Pressable>;
}
export function TreePhotoStrip({photos,onOpen}:{photos:Photo[];onOpen:(p:Photo)=>void}){
 const images=photos.filter(p=>p.observation_id==null);
 const [width,setWidth]=useState(0),[index,setIndex]=useState(0);
 const scroll=useRef<ScrollView>(null);const current=useRef(0);
 const signature=images.map(p=>p.photo_id).join(',');
 useEffect(()=>{current.current=0;setIndex(0);scroll.current?.scrollTo({x:0,animated:false});},[signature]);
 useEffect(()=>{if(width>0)scroll.current?.scrollTo({x:Math.min(current.current,Math.max(0,images.length-1))*width,animated:false});},[width,images.length]);
 if(!images.length)return <View style={s.empty}><Text style={s.muted}>No tree photo yet</Text></View>;
 return <View style={s.strip} onLayout={e=>setWidth(e.nativeEvent.layout.width)}>{width>0?(images.length===1?<Preview key={images[0].photo_id} photo={images[0]} width={width} onOpen={onOpen}/>:<><ScrollView ref={scroll} horizontal pagingEnabled nestedScrollEnabled decelerationRate="fast" showsHorizontalScrollIndicator={false} style={{width,flexGrow:0}} onMomentumScrollEnd={e=>{const i=Math.max(0,Math.min(images.length-1,Math.round(e.nativeEvent.contentOffset.x/width)));current.current=i;setIndex(i);}}>{images.map(p=><Preview key={p.photo_id} photo={p} width={width} onOpen={onOpen}/>)}</ScrollView><View style={s.counter}><Text style={s.muted}>{Math.min(index+1,images.length)} / {images.length}</Text></View></>):<ActivityIndicator color="#22583F"/>}</View>;
}
export function FullPhoto({photo,onClose}:{photo:Photo;onClose:()=>void}){const [failed,setFailed]=useState(false),[retry,setRetry]=useState(0);return <Modal visible animationType="fade" onRequestClose={onClose} presentationStyle="fullScreen"><View style={s.full}><Pressable accessibilityRole="button" onPress={onClose} style={s.close}><Text style={s.white}>✕ Close</Text></Pressable>{failed?<View style={{flex:1,justifyContent:'center',alignItems:'center',gap:18}}><Text style={s.white}>Photo could not load.</Text><Pressable onPress={()=>{setFailed(false);setRetry(v=>v+1)}}><Text style={s.white}>Try again</Text></Pressable></View>:<Image key={retry} source={{uri:photo.image_reference}} resizeMode="contain" style={{flex:1,width:'100%'}} onError={()=>setFailed(true)}/>}</View></Modal>}
const s=StyleSheet.create({strip:{width:'100%',alignSelf:'stretch',alignItems:'center'},preview:{borderRadius:14,overflow:'hidden',backgroundColor:'#E2EDDA'},image:{width:'100%',height:'100%'},counter:{alignItems:'center',paddingTop:8},muted:{color:'#617568'},action:{color:'#22583F',fontWeight:'600',padding:8},empty:{minHeight:120,flexGrow:1,backgroundColor:'#E2EDDA',borderRadius:14,alignItems:'center',justifyContent:'center'},full:{flex:1,backgroundColor:'#101712',paddingTop:48,paddingBottom:20},close:{alignSelf:'flex-end',padding:16},white:{color:'white',fontSize:16,fontWeight:'600'}});
