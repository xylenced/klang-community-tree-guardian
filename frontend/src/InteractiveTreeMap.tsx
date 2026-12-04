import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import MapView, { Marker, UrlTile, Region } from 'react-native-maps';
import * as Location from 'expo-location';
import type { Tree } from './api';
import { nearbyTrees, distanceLabel, Point } from './nearby';

type Candidate = { key: number; scientificName: string; canonicalName?: string; rank?: string; taxonomicStatus?: string };
type Props = { trees: Tree[]; selected: Tree | null; onSelect: (tree: Tree) => void; onOpen: (tree: Tree) => void; onMapTouch: (active: boolean) => void };
const fallback: Region = { latitude: 3.0449, longitude: 101.4456, latitudeDelta: 0.06, longitudeDelta: 0.06 };
const coordinates = (t: Tree) => ({ latitude: Number(t.latitude), longitude: Number(t.longitude) });
const valid = (t: Tree) => t.latitude != null && t.longitude != null && String(t.latitude).trim() !== '' && String(t.longitude).trim() !== '' && Number.isFinite(Number(t.latitude)) && Number.isFinite(Number(t.longitude)) && Math.abs(Number(t.latitude)) <= 90 && Math.abs(Number(t.longitude)) <= 180;
const label = (t: Tree) => `KCTG-${String(t.tree_id).padStart(3, '0')}`;
const regionAt = (p: {latitude: number; longitude: number}, delta = 0.015): Region => ({...p, latitudeDelta: delta, longitudeDelta: delta});
function timeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => { const timer = setTimeout(() => reject(new Error('Location request timed out')), ms); promise.then(v => { clearTimeout(timer); resolve(v); }, e => { clearTimeout(timer); reject(e); }); });
}
function Button({title, onPress, disabled = false}: {title: string; onPress: () => void; disabled?: boolean}) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[styles.button, disabled && {opacity: .5}]}><Text style={styles.buttonText}>{title}</Text></Pressable>;
}
export default function InteractiveTreeMap({trees, selected, onSelect, onOpen, onMapTouch}: Props) {
  const map = useRef<MapView>(null);
  const alive = useRef(false);
  const request = useRef(0);
  const searchRequest = useRef(0);
  const touchCallback = useRef(onMapTouch);
  touchCallback.current = onMapTouch;
  const [initial, setInitial] = useState<Region | null>(null);
  const [origin,setOrigin]=useState<Point|null>(null);
  const [permission, setPermission] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locationMessage, setLocationMessage] = useState('Requesting your location…');
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [taxon, setTaxon] = useState<Candidate | null>(null);
  const [layer, setLayer] = useState(false);
  const [searching, setSearching] = useState(false);
  const [gbifMessage, setGbifMessage] = useState('');
  const [showCandidates, setShowCandidates] = useState(false);
  const mapped = trees.filter(valid);
  const chosen = selected ?? null;
  const nearby=nearbyTrees(mapped,origin);
  const locate = async () => {
    const token = ++request.current;
    const active = () => alive.current && token === request.current;
    setLocating(true); setOrigin(null); setLocationMessage('Requesting your location…');
    try {
      const p = await Location.requestForegroundPermissionsAsync();
      if (!active()) return;
      setPermission(p.granted);
      if (!p.granted) throw new Error('Location permission denied. Enable it in your phone settings to use My location.');
      if (!(await Location.hasServicesEnabledAsync())) throw new Error('Location services are off. Turn on GPS and try again.');
      const position = await timeout(Location.getCurrentPositionAsync({accuracy: Location.Accuracy.Balanced}), 15000);
      if (!active()) return;
      const r = regionAt({latitude: position.coords.latitude, longitude: position.coords.longitude});
      setOrigin({latitude:r.latitude,longitude:r.longitude});
      setInitial(old => old ?? r);
      map.current?.animateToRegion(r, 650);
      setLocationMessage('Map centred on your location.');
    } catch (e) {
      if (!active()) return;
      setInitial(old => old ?? (chosen && valid(chosen) ? regionAt(coordinates(chosen), .035) : fallback));
      setLocationMessage(e instanceof Error ? e.message : 'Unable to get location.');
    } finally { if (active()) setLocating(false); }
  };
  useEffect(() => {
    alive.current = true; void locate();
    return () => { alive.current = false; request.current++; searchRequest.current++; touchCallback.current(false); };
  }, []);
  useEffect(() => {
    searchRequest.current++; setCandidates([]); setTaxon(null); setLayer(false); setSearching(false); setGbifMessage(''); setShowCandidates(false);
  }, [chosen?.tree_id, chosen?.species]);
  const lookup = async () => {
    const name = chosen?.species?.trim();
    if (!name || /unspecified|unknown/i.test(name)) {setGbifMessage('No species name recorded for this tree.'); return;}
    const token = ++searchRequest.current;
    setSearching(true); setGbifMessage(''); setCandidates([]); setTaxon(null); setLayer(false); setShowCandidates(true);
    const controller = new AbortController(); const timer = setTimeout(() => controller.abort(), 12000);
    try {
      // Search supports vernacular names; require user confirmation rather than guessing the species.
      const response = await fetch(`https://api.gbif.org/v1/species/search?q=${encodeURIComponent(name)}&rank=SPECIES&limit=20`, {signal: controller.signal});
      if (!response.ok) throw new Error(`GBIF request failed (${response.status})`);
      const result = await response.json();
      if (!alive.current || token !== searchRequest.current) return;
      const rows: Candidate[] = Array.isArray(result.results) ? result.results.filter((r: Candidate) => Number.isInteger(r.key) && r.scientificName && r.rank === 'SPECIES') : [];
      const unique = [...new Map(rows.map(r => [r.key, r])).values()];
      setCandidates(unique.slice(0, 8));
      setGbifMessage(unique.length ? 'Choose the correct scientific name to display its recorded distribution.' : 'No species match found. Try checking the scientific name in the tree record.');
    } catch (e) { if (alive.current && token === searchRequest.current) setGbifMessage('GBIF lookup failed. Check your connection and try again.'); }
    finally { clearTimeout(timer); if (alive.current && token === searchRequest.current) setSearching(false); }
  };
  const chooseTaxon = (candidate: Candidate) => { setTaxon(candidate); setLayer(true); setShowCandidates(false); setGbifMessage('GBIF occurrence records are not community tree registrations.'); };
  return <View style={styles.wrap}>
    {!initial ? <View style={styles.loading}><ActivityIndicator color="#22583F"/><Text style={styles.note}>{locationMessage}</Text></View> :
      <View style={styles.mapWrap} onTouchStart={() => onMapTouch(true)} onTouchEnd={() => onMapTouch(false)} onTouchCancel={() => onMapTouch(false)}>
        <MapView ref={map} style={StyleSheet.absoluteFillObject} initialRegion={initial} scrollEnabled zoomEnabled rotateEnabled pitchEnabled showsUserLocation={permission} showsMyLocationButton={false} onRegionChangeComplete={() => onMapTouch(false)}>
          {layer && taxon && <UrlTile key={taxon.key} urlTemplate={`https://api.gbif.org/v2/map/occurrence/density/{z}/{x}/{y}@1x.png?srs=EPSG:3857&taxonKey=${taxon.key}&style=classic.point`} tileSize={512} maximumZ={20} zIndex={1} opacity={0.8}/>}
          {mapped.map(t => <Marker key={t.tree_id} coordinate={coordinates(t)} title={t.species || label(t)} description={label(t)} pinColor={chosen?.tree_id === t.tree_id ? '#22583F' : '#6B9C55'} onPress={() => onSelect(t)} onCalloutPress={() => onOpen(t)}/>)}
        </MapView>
      </View>}
    <Text style={styles.note}>{locationMessage}</Text>
    <Button title={locating ? 'Finding location…' : 'My location'} disabled={locating} onPress={() => void locate()}/>
    <Button title="Show all trees" disabled={!initial || !mapped.length} onPress={()=>{if(mapped.length===1)map.current?.animateToRegion(regionAt(coordinates(mapped[0])),600);else map.current?.fitToCoordinates(mapped.map(coordinates),{edgePadding:{top:50,right:50,bottom:50,left:50},animated:true});}}/>
    <Text style={styles.heading}>Nearby trees · within 1 km</Text>
    <Text style={styles.note}>{origin ? `${nearby.length} nearby trees · ${mapped.length} registered trees on map` : 'Enable location to find nearby trees. All registered markers remain visible.'}</Text>
    {origin && nearby.length===0 && <Text style={styles.note}>No nearby trees found within 1 km.</Text>}
    {nearby.map(({tree,distance})=><Pressable key={tree.tree_id} style={styles.card} onPress={()=>{onSelect(tree);map.current?.animateToRegion(regionAt(coordinates(tree),.009),600);}}><Text style={styles.heading}>{tree.species || label(tree)}</Text><Text style={styles.note}>{label(tree)} · {distanceLabel(distance)} · {tree.location_description}</Text><Button title="Open tree details" onPress={()=>onOpen(tree)}/></Pressable>)}
    {chosen && <View style={styles.card}><Text style={styles.heading}>{chosen.species || 'Tree species unspecified'}</Text><Text style={styles.note}>{label(chosen)} · {chosen.location_description}</Text>
      <Button title="Centre on selected tree" disabled={!initial || !valid(chosen)} onPress={() => map.current?.animateToRegion(regionAt(coordinates(chosen), .009), 600)}/>
      <Button title="Open tree details" onPress={() => onOpen(chosen)}/>
      <Text style={styles.heading}>GBIF species distribution</Text>
      <Text style={styles.note}>Optional layer showing published species occurrence records, not your registered trees.</Text>
      <Button title={searching ? 'Searching GBIF…' : 'Find species on GBIF'} disabled={searching} onPress={() => void lookup()}/>
      {searching && <ActivityIndicator color="#22583F"/>}
      {showCandidates && candidates.map(c => <Pressable key={c.key} style={styles.candidate} onPress={() => chooseTaxon(c)}><Text style={styles.heading}>{c.canonicalName ?? c.scientificName}</Text><Text style={styles.note}>{c.scientificName} · {c.taxonomicStatus ?? 'Check taxonomy'}</Text></Pressable>)}
      {taxon && <><Text style={styles.note}>Selected: {taxon.scientificName}</Text><Button title={layer ? 'Hide GBIF distribution' : 'Show GBIF distribution'} onPress={() => setLayer(v => !v)}/><Button title="View species details on GBIF" onPress={() => {void Linking.openURL(`https://www.gbif.org/species/${taxon.key}`).catch(() => setGbifMessage('Unable to open browser.'));}}/></>}
      {!!gbifMessage && <Text style={styles.note}>{gbifMessage}</Text>}
      {layer && <Text style={styles.note}>Data: GBIF.org · occurrence density. Zoom out to see broader distribution.</Text>}
    </View>}
  </View>;
}
const styles = StyleSheet.create({wrap:{gap:12},mapWrap:{height:360,borderRadius:16,overflow:'hidden',backgroundColor:'#E2EDDA'},loading:{height:240,alignItems:'center',justifyContent:'center',gap:12,backgroundColor:'#E2EDDA',borderRadius:16,padding:16},note:{fontSize:12,lineHeight:18,color:'#617568'},heading:{fontSize:16,fontWeight:'600',color:'#17392E'},card:{backgroundColor:'white',borderRadius:16,padding:16,gap:12},button:{backgroundColor:'#22583F',padding:13,borderRadius:12},buttonText:{color:'white',fontWeight:'600',textAlign:'center'},candidate:{borderWidth:1,borderColor:'#D4DDD2',borderRadius:10,padding:12,gap:4}});
