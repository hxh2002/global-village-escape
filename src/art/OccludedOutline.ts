import * as T from 'three';

/**
 * A cropped camera shares the main camera's Z mapping. First record the
 * observer's actual skinned surface, then test whole (unperforated) blockers
 * against that depth. White means the blocker is nearer. Reading the centre
 * and four neighbours of the depth image gives a single exterior contour,
 * even for a coat or hair built out of many intersecting pieces.
 */
export class OccludedOutline {
  readonly rect=new T.Vector4();
  readonly patch=new T.WebGLRenderTarget(224,224,{
    depthTexture:new T.DepthTexture(224,224), minFilter:T.NearestFilter,magFilter:T.NearestFilter,
  });
  private readonly camera=new T.OrthographicCamera();
  private readonly scene=new T.Scene();
  private readonly centre=new T.Vector3();
  private readonly blank=new T.BufferGeometry();
  private readonly skin=new T.MeshBasicMaterial({colorWrite:false});
  private readonly white=new T.MeshBasicMaterial({color:0xffffff,depthWrite:false,side:T.DoubleSide});
  private readonly actor=new T.SkinnedMesh(this.blank,this.skin);
  private readonly walls:T.Mesh[]=[];
  private count=0;
  constructor(){
    this.actor.frustumCulled=false;
    this.actor.matrixAutoUpdate=false;
    this.scene.background=new T.Color(0);
    this.scene.add(this.actor);
  }

  begin(){this.count=0;}
  block(mesh:T.Mesh){
    if(!mesh.visible)return;
    let ghost=this.walls[this.count++];
    if(!ghost){
      ghost=new T.Mesh(this.blank,this.white);
      ghost.matrixAutoUpdate=false;
      ghost.renderOrder=1;
      this.scene.add(ghost);this.walls.push(ghost);
    }
    ghost.visible=true;
    ghost.geometry=mesh.geometry;
    mesh.updateWorldMatrix(true,false);
    ghost.matrix.copy(mesh.matrixWorld);
    ghost.matrixWorldNeedsUpdate=true;
  }

  draw(renderer:T.WebGLRenderer, camera:T.OrthographicCamera, actor:T.SkinnedMesh|undefined,
       width:number,height:number){
    if(!actor||this.count===0)return false;
    this.actor.geometry=actor.geometry;
    this.actor.skeleton=actor.skeleton;
    this.actor.bindMatrix.copy(actor.bindMatrix);
    this.actor.matrix.copy(actor.matrixWorld);
    this.actor.matrixWorldNeedsUpdate=true;
    for(let i=this.count;i<this.walls.length;i++)this.walls[i].visible=false;
    this.centre.set(0,1,0).applyMatrix4(actor.matrixWorld).project(camera);
    // Snap to scene texels so the band stays still during camera pans.
    const n=Math.max(this.patch.width,Math.ceil(4.7*height*camera.zoom/(camera.top-camera.bottom)));
    const x=Math.round((this.centre.x+1)*width*.5-n*.5),y=Math.round((1-this.centre.y)*height*.5-n*.5);
    this.camera.copy(camera);
    this.camera.setViewOffset(width,height,x,y,n,n);
    this.rect.set(x/width,1-(y+n)/height,n/width,n/height);
    renderer.setRenderTarget(this.patch);
    renderer.render(this.scene,this.camera);
    return true;
  }

  dispose(){
    this.scene.clear();this.blank.dispose();this.skin.dispose();this.white.dispose();
    this.patch.depthTexture?.dispose();this.patch.dispose();
  }
}
