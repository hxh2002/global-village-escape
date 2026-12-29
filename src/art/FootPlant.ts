import { Bone, MathUtils, Matrix4, Quaternion, Vector3 } from 'three';
import { feetAt, type Gait } from '../core/Gait';

export type FloorSample = (x:number,z:number)=>number;
const down = new Vector3(0,-1,0);
const up = new Vector3(0,1,0);
const side = new Vector3(1,0,0);

type Leg = {
  thigh: Bone;
  shin: Bone;
  ankle: Bone;
  target: Vector3;
  rotation: Quaternion;
  foot: number;
};

/**
 * Translate collision-resolved contacts into three rotations. The skeleton
 * lives in hip space, whereas a contact stays fixed in world space until toe
 * off. Use the actual root scale (local player, AI or spectator) and sample
 * each foot separately on a staircase. No bone is resized to reach a target.
 */
export class FootPlant {
  readonly heels = new Map<Bone,Bone>();
  private readonly pair: Leg[];
  private readonly inverse = new Matrix4();
  private readonly unturn = new Quaternion();
  private readonly q = new Quaternion();
  private readonly v = new Vector3();
  private readonly d = new Vector3();
  private readonly pole = new Vector3();
  private readonly knee = new Vector3();
  private readonly end = new Vector3();
  private engaged = false;

  constructor(private readonly hips:Bone, private readonly body:Bone, left:Bone, right:Bone, guard:boolean) {
    this.pair = [left,right].map(shin=>{
      const ankle = new Bone();
      ankle.name = shin === left ? 'sole.L' : 'sole.R';
      ankle.position.y = guard ? -.46 : -.355;
      shin.add(ankle);
      this.heels.set(shin,ankle);
      return {thigh:shin.parent as Bone,shin,ankle,foot:guard?.13:.117,
        target:new Vector3(),rotation:new Quaternion()};
    });
  }

  /** Return the IK joints to the animation clip before it is sampled.
   * Keep the sagittal angle, so the transition to a crouch stays fluid. */
  release(dt:number){
    if(!this.engaged)return;
    this.engaged = false;
    const a=1-Math.exp(-21*dt);
    for(const {thigh,shin,ankle} of this.pair){
      for(const bone of [thigh,shin,ankle]){
        const r=bone.rotation;
        r.set(bone===ankle ? r.x*(1-a):r.x,r.y*(1-a),r.z*(1-a));
        if(Math.abs(r.y)+Math.abs(r.z)+(bone===ankle?Math.abs(r.x):0)>.0001)this.engaged=true;
      }
    }
  }

  solve(g:Gait, floor?:FloorSample){
    this.engaged=true;
    const positions=feetAt(g);
    this.hips.updateWorldMatrix(true,false);
    const sceneRoot=this.body.parent!;
    const scale=sceneRoot.scale.y;
    const level=sceneRoot.position.y;
    let settle = 0;
    for(let i=0;i<2;i++) {
      const f=positions[i], leg=this.pair[i];
      const {thigh,shin,ankle,foot,target,rotation}=leg;
      // Ignore a floor on a different storey when a boot nears a ledge.
      const h=floor?.(f.x,f.z)??level;
      const base=Math.abs(h-level)<.38 ? h : level;
      const turn=f.heading-sceneRoot.rotation.y;
      const angle=sceneRoot.rotation.y+MathUtils.clamp(Math.atan2(Math.sin(turn),Math.cos(turn)),-1.11,1.11);
      rotation.setFromAxisAngle(up,angle);
      if(!f.planted)rotation.multiply(this.q.setFromAxisAngle(side,Math.min(.85,f.lift*2.7)));
      target.set(f.x,base+foot*scale+f.lift,f.z);
      // Solve the lowest required pelvis height before changing either leg.
      const hip=this.v.copy(thigh.position).applyMatrix4(this.hips.matrixWorld);
      const dx=(target.x-hip.x)/scale, dz=(target.z-hip.z)/scale;
      const reach=-shin.position.y-ankle.position.y-.001;
      const high=Math.sqrt(Math.max(0,reach*reach-dx*dx-dz*dz));
      const deficit=(hip.y-target.y)/scale-high;
      // Keep the weak-foot swing from pulling the weight-bearing hip down.
      settle=Math.max(settle,Math.min(deficit,f.planted?.245:.075));
    }
    this.body.position.y-=settle;
    this.hips.updateWorldMatrix(true,false);
    this.inverse.copy(this.hips.matrixWorld).invert();
    this.hips.getWorldQuaternion(this.unturn).invert();
    for(const {thigh,shin,ankle,target,rotation} of this.pair){
      const a=-shin.position.y, b=-ankle.position.y;
      const dir=this.d.copy(target).applyMatrix4(this.inverse).sub(thigh.position);
      const distance=MathUtils.clamp(dir.length(),Math.abs(a-b)+.001,a+b-.0001);
      dir.normalize();
      // The knee bends forwards in the torso's local plane. Projecting the
      // pole onto the normal plane keeps the two-bone solution continuous.
      const pole=this.pole.set(0,0,1);
      pole.addScaledVector(dir,-dir.z).normalize();
      const along=(a*a+distance*distance-b*b)/(2*distance);
      const half=Math.sqrt(Math.max(0,a*a-along*along));
      this.knee.copy(dir).multiplyScalar(along).addScaledVector(pole,half);
      this.end.copy(dir).multiplyScalar(distance).sub(this.knee);
      thigh.quaternion.setFromUnitVectors(down,this.knee.normalize());
      this.q.setFromUnitVectors(down,this.end.normalize());
      shin.quaternion.copy(thigh.quaternion).invert().multiply(this.q);
      ankle.quaternion.copy(this.q).invert().multiply(this.unturn).multiply(rotation);
    }
  }
}
