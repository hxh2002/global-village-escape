import {Projection,axesFor,project,texture,oval,seedAt,type Stack} from '../src/engine'
import {species,treeKinds,treeModel,type Species} from '../src/arcade/models/trees'

const view=new Projection(),angle=document.querySelector('input')!
let batch=0,frame=0
const cells:{ctx:CanvasRenderingContext2D,model:Stack,kind:Species}[]=[]
for(const kind of treeKinds){
  const row=document.createElement('section')
  const heading=document.createElement('h2'),latin=document.createElement('span')
  heading.textContent=species[kind].name
  latin.textContent=kind.toUpperCase()
  heading.append(latin)
  row.append(heading)
  for(let i=0;i<5;i++){
    const canvas=document.createElement('canvas')
    canvas.width=86;canvas.height=83
    const ctx=canvas.getContext('2d')!
    ctx.imageSmoothingEnabled=false
    row.append(canvas)
    cells.push({ctx,kind,model:treeModel(kind,seedAt(i,0))})
  }
  document.querySelector('#rows')!.append(row)
}
function paint(){
  frame=0
  view.orient(+angle.value*Math.PI/180)
  document.querySelector('output')!.textContent=angle.value+'°'
  document.querySelector('#batch')!.textContent='No. '+String(batch+1).padStart(3,'0')
  for(const {ctx,model} of cells){
    const pic=project(model,axesFor(view,.15),true)
    ctx.clearRect(0,0,86,83)
    oval(ctx,43,72,17,5,'#081228')
    oval(ctx,43,72,7,3,'#030c22')
    ctx.drawImage(texture(pic),43+pic.left,72+pic.top)
  }
}
angle.oninput=()=>{if(!frame)frame=requestAnimationFrame(paint)}
document.querySelector('button')!.onclick=()=>{
  batch++
  cells.forEach((p,i)=>p.model=treeModel(p.kind,seedAt(i%5,batch)))
  if(!frame)frame=requestAnimationFrame(paint)
}
paint()
