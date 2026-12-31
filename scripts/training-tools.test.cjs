const fs=require('node:fs');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const {test}=require('node:test');
const ts=require('typescript');
function load(file){const exports={};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
}).outputText,{exports,require:name=>name==='@react-native-async-storage/async-storage'?{default:{getItem:async()=>null,setItem:async()=>{}}}:require(name)});return exports;}
const {PlateCalculator,standardPlates,warmupSets,recommendProgression}=load('src/features/workouts/TrainingTools.ts');
test('plate loads are balanced, bounded and explicit when a target cannot be loaded',()=>{
  assert.equal(standardPlates('kg').calculate(100).plates.map(p=>`${p.count}x${p.weight}`).join(','),'1x25,1x15');
  const fractional=new PlateCalculator(20,[20,5]).calculate(47);
  assert.equal(fractional.achievable,40);
  assert.equal(fractional.remainder,7);
  assert.throws(()=>new PlateCalculator(20,[0]));
  assert.throws(()=>standardPlates('kg').calculate(10));
  assert.ok(warmupSets(100,20).every(set=>set.weight<100));
});
test('progression uses complete working sets and does not treat warmups or missing data as success',()=>{
  const sets=Array.from({length:3},()=>({reps:12,weight_kg:80}));
  assert.equal(recommendProgression(sets,3,8,12).weightKg,82.5);
  assert.equal(recommendProgression(sets,3,8,12).reps,8);
  assert.equal(recommendProgression([{reps:5,weight_kg:20,is_warmup:true},...sets],3,8,12).weightKg,82.5);
  assert.equal(recommendProgression(sets.slice(0,2),3,8,12),null);
  assert.equal(recommendProgression([{reps:NaN,weight_kg:80},...sets],3,8,12),null);
});
test('every starter resolves as a complete editable prescription or reports missing exercises',()=>{
  const {STARTER_PROGRAMS,resolveProgram}=load('src/features/workouts/programs.ts');
  const library=[...new Set(STARTER_PROGRAMS.flatMap(p=>p.days.flatMap(d=>d.exercises.map(e=>e.name))))].map((name,id)=>({name,id:String(id)}));
  for(const program of STARTER_PROGRAMS){const resolved=resolveProgram(program,library);assert.equal(resolved.missing.length,0);assert.equal(resolved.days.length,program.days.length);}
  assert.ok(resolveProgram(STARTER_PROGRAMS[0],[]).missing.length>0);
});
test('workout drafts isolate accounts and persist only explicit edits with stable unchanged state',()=>{
  const {useWorkoutDraft}=load('src/features/workouts/useWorkoutDraft.ts');
  useWorkoutDraft.getState().setTarget('owner:session','bench',1,{reps:8,weight_kg:80});
  const first=useWorkoutDraft.getState();
  first.setTarget('owner:session','bench',1,{reps:8,weight_kg:80});
  assert.equal(useWorkoutDraft.getState(),first);
  assert.equal(useWorkoutDraft.getState().drafts['other:session'],undefined);
  first.clear('owner:session');
  assert.equal(useWorkoutDraft.getState().drafts['owner:session'],undefined);
});
