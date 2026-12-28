export function dice(seed:number){
  return (n:number)=>{seed=Math.imul(1664525,seed)+1013904223|0;return Math.floor((seed>>>0)/4294967296*n)}
}

// Stable under object insertion, culling, camera turns and frame timing.
export function seedAt(x:number,z:number,salt=0){
  let h=Math.imul(Math.round(x*100)^salt,0x1f123bb5)
  h=(h^(h>>>13))^Math.imul(Math.round(z*100),0x5f356495)
  h=Math.imul(h^(h>>>16),0x7feb352d)
  h=Math.imul(h^(h>>>15),0x846ca68b)
  return (h^(h>>>16))>>>0
}
