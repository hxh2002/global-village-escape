import type {Crossing} from '../core/NightShift'

export const replies=[
  {title:'药袋上的铅笔字',line:'护士接过药，搭早班渡船去了旧站台。八点十分，她打回来，喘着气笑了。“他说，书别替我还。书里那张电路图，我还要用。”'},
  {title:'把名字念给我听',line:'刘老师握着听筒，把那张寻人单翻了个面。“旧站台，排水泵房。我记住了。玛拉，你在七号门等我，咱们把药一起送过去。”'}
] as const
export function welcome(proof:Crossing){
  if(proof.detained===true)return '昨晚，校长把我扣在了值班室。天一亮，他放我走了。赶到南岸时，刘老师还在七号门排队。她一把攥住我，手里那包药掉了一地。'
  if(proof.detained===false)return '刘老师坐头班船过来，我在码头接她。她把药袋塞给我，自己去窗口排队。“你认得那天接电报的人吗？”'
  return '刘老师在七号门排队。她把一只药袋递给我。“玛拉，那晚接电报的人，你认得吗？”'
}
export function inventory(proof:Crossing){
  return proof.paper&&proof.wire?'交接单原件 · 学校回电':proof.paper?'交接单原件':'学校回电'
}
export type Page='intro'|'gate'|'motor'|'shift'|'dial'|'call'|'end'|'pause'|'log'|'reset'
export function record(page:Page,p:Crossing,stage:number,reply:0|1){
  switch(page){
    case 'intro':return {tag:'周日　06:48　／　报务员 · 玛拉',title:'沿河路七号',body:stage?[
      '', '进门的底联就在我口袋里。沿江往东，坐渡台去交班亭。',
      '绞盘通了电。渡台靠岸时走上去，过河找周五的值班簿。',
      '周五签收的是廖护士。她的分机是 03，东头的医务室有电话。'
    ][stage]:welcome(p)+'\n我把药收好。“您在这儿等我。我去找周五晚上签收的人。”'}
    case 'gate':return {tag:'周五　／　南岸收货底联',title:'最后一栏写的是人',
      body:'临运 0719　电机一台　随车试机一人\n签收　21:06　　　　撤单　21:12\n'+
        (p.paper?'门卫把两联拼在一起。撕口对上了。他给我亮了五秒绿灯。“沿江走，过了绞盘就能看见交班亭。”':
        '我把学校抄来的电文递给门卫。他指了指那条栈桥。“副本开不了绿灯。巡灯一照过来，就站住别动。”')}
    case 'motor':return {tag:'缆车房　／　接线盒',title:'给绞盘送电',
      body:'保险丝只剩一根。顺着铜线找，哪只开关连着渡台的绞盘？'}
    case 'shift':return {tag:'周五　／　交班簿',title:'谁接了 0719 次货车？',
      body:'21:06　南岸签收　　21:12　本站撤单\n两班人都在交班簿上签了字。我要找接到刘师傅的那一位。'}
    case 'dial':return {tag:'医务室　／　内线交换台',title:'接廖护士的分机',
      body:'我翻开随身记录。周五前半班，廖护士，分机 03。听筒里传来一声长音。'}
    case 'call':return {tag:'医务室　／　廖护士',title:'“他还在旧站台。”',
      body:'“泵房进了水。站长怕误了抢修，破例让建平搭了货车。我照实写了回执，他又怕上头追究，叫人把电报撤了。”\n“建平守了两夜。早班船就要开了，药我能捎过去。要不，你先给他姐回个电话？”'}
    case 'end':return {tag:'第二章　／　南岸　·　旧站台有了回音',title:replies[reply].title,body:replies[reply].line}
    case 'reset':return {tag:'第二章　／　南岸',title:'回到七号门前？',body:'本次沿途进度会清除，已收录的回音会保留。重新出发时，带上第一章最近一次送出的证据。'}
    case 'pause':return {tag:'第二章　／　南岸',title:'在这里歇一歇',body:'A、D 或方向键左右移动，按空格跳过断口。到柜台按 E。巡灯扫过来就停步，亮红时松开方向键。渡台靠岸后直接走上去。\n已办完的手续会保留。'}
    case 'log':return {tag:'报务员 · 随身记录',title:inventory(p),body:[
      '学校电工刘建平周五跟着 0719 次货车到南岸。刘老师在七号门等我的消息。',
      '进门底联记着两次盖章。21:06 签收，21:12 撤单。那六分钟里，有人换了班。',
      '绞盘接好了。过河后去交班亭，找签收时值班的护士。',
      '21:10 交班。前半班的廖护士用 03 分机。去东边的医务室，问她刘师傅在哪儿。'
    ].slice(0,stage+1).join('\n')}
  }
}
export const choices={
  motor:['一号','二号','三号'],
  shift:['廖护士 · 03　20:00 – 21:10','方护士 · 07　21:10 – 22:00'],
  dial:['01','03','07'],
  call:['先送药','先回电话']
}
export function reject(page:Page,option:number){
  if(page==='motor'&&option!==1)return option===0?'仓门升了一截。沿着最左边的绞盘线往下找。':'报房的电铃响了。绞盘线从报房线下穿过去。'
  if(page==='dial'&&option!==1)return option===0?'“这里是总机。转廖护士，请拨零三。”':'“我姓方，廖姐在隔壁。你拨零三。”'
  if(page==='shift'&&option!==0)return '方护士接班时，刘师傅已经到站四分钟了。再看看签收时间。'
  return ''
}
