// The jaw and crown of the unadorned pixel head are -9.9 and 13.5.
// Hats, locks and the school unit's peak are outside this measurement.
export function proportions(index:number){
  const chin=[1.609,1.657,1.54,1.674,1.924][index]
  const unit=chin/5/(index===4?24:23.4)
  return {chin,unit,center:chin+unit*(index===4?12:9.9),width:unit*.88}
}
