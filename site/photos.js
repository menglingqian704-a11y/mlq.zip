const galleryNotes={
  "游戏界面": [
    "界面设计",
    "草坪、木牌和植物把不同页面串成同一个花园。角色已经很抢眼，登录框和关卡按钮就用整块底色托住，让玩家一眼找到下一步。"
  ],
  "播客网站": [
    "网页设计",
    "首屏把最新一期和播放键放在一起，往下才是往期节目和主播介绍。红色在黑白插画间反复出现，沿着它就能找到播放入口。"
  ],
  "像素风作品集": [
    "网页设计",
    "悬浮的小岛像一张立体名片。每个项目都有自己的像素场景，标题和按钮却始终留在浅色区域，让人能在看插画时顺手读完介绍。"
  ],
  "摄影网站": [
    "首屏设计",
    "相机悬在一座微缩山谷上方，镜头里又映出一片风景。左侧留出大块蓝天放标题，让视线从文字自然移到镜头中央。"
  ],
  "星巴克点单界面": [
    "移动端交互",
    "赶时间的人打开首页，先要分清到店取还是送到家。两个入口并排放在会员卡下方，用门店和骑手区分，优惠活动则集中在顶部。"
  ],
  "游故宫导览界面": [
    "路线导航",
    "游览路线多，难的是让人出发前就能看懂差别。每条路线都列出建筑数量和步行距离，方便游客按时间和体力做选择。"
  ],
  "篮球游戏大厅": [
    "游戏交互",
    "书桌变成了一张可以探索的地图。拳台、球场和玩具车分别对应不同玩法，搭配短标签，让玩家能从熟悉的物件找到游戏入口。"
  ],
  "声音与交互装置": [
    "交互装置",
    "城市噪声看不见，怎样让观众感受到它的强弱？展板从街区分贝地图出发，逐步展示可穿戴头盔、声控影像和现场投影之间的联系。"
  ],
  "如虎添亿": [
    "潮玩设计",
    "老虎抱着金元宝，眉毛和脸颊也像两朵祥云。把这些圆润的形状延续到侧面和背面，转动玩偶时仍能认出它憨厚的神态。"
  ],
  "HEY! FUDGE": [
    "角色设计",
    "深色脸庞和蓬松白毛是这只小羊最醒目的特征。从五视图到表情包，眼睛和舌头只要稍微换个位置，就能从好奇变成调皮。"
  ],
  "秦皇岛 · 日落与海鸥": [
    "摄影手记",
    "太阳贴近海平线，恰好留出一片明亮的天空。展翅的海鸥从这片空白中掠过，和水面上密密的鸟群拉开了距离。"
  ],
  "北京 · 天安门": [
    "摄影手记",
    "从花坛旁向上看，前景的黄花、城墙的红和天空的蓝分成三层。斜向延伸的屋檐把视线带向右侧的一排红旗。"
  ],
  "雪场 · 逆光": [
    "摄影手记",
    "雪地反光很强，人物的暗部容易连成一片。护目镜上那一点橙色反光留住了脸的朝向，肩头的亮边勾出了身后的雪山。"
  ],
  "杭州 · 月下灯光": [
    "摄影手记",
    "几束蓝光从建筑两侧伸向云层，月亮正落在它们之间。画面下方留给水中的倒影，让笔直的光束在波纹里散开。"
  ],
  "上海 · 浦江夜色": [
    "摄影手记",
    "高楼的灯光挤在江岸上，到了水面却被拉成一条条彩色光带。横幅构图给两端的楼群留出空间，也让江面成为夜景的一部分。"
  ],
  "北京 · 天坛": [
    "摄影手记",
    "从廊檐和围墙之间望向祈年殿，近处的阴影像一道画框。夕阳只照亮几层屋檐，圆形殿顶和斜向墙线的对比格外清楚。"
  ],
  "长春 · 秋日列车": [
    "摄影手记",
    "铁轨从画面下方延伸到远处，把视线引向迎面而来的列车。金黄的树冠占了大半画面，衬得远处那节车厢格外小。"
  ]
};
for(const album of document.querySelectorAll('#photos,#designs,#development,#contest')){
 const stage=album.querySelector('.photo-stage'),main=stage.querySelector('img'),thumbs=[...album.querySelectorAll('.filmstrip button:not(.zoom-design)')];
 let index=0,start;
 const zoom=album.querySelector('.zoom-design');
 function magnify(on){
  stage.classList.toggle('enlarged',on);
  stage.scrollTo(0,0);
  zoom.textContent=on?'缩小':'放大';
  zoom.setAttribute('aria-pressed',String(on));
 }
 if(zoom){
  zoom.onclick=stage.onclick=()=>magnify(!stage.classList.contains('enlarged'));
  stage.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();zoom.click()}};
 }
 function select(n){
  if(zoom)magnify(false);
  index=(n+thumbs.length)%thumbs.length;
  thumbs.forEach((t,i)=>t.setAttribute('aria-pressed',String(i===index)));
  main.src=thumbs[index].firstElementChild.src;
  main.alt=thumbs[index].getAttribute('aria-label');
  const note=album.querySelector('.work-note');
  const [category,copy]=galleryNotes[main.alt];
  note.querySelector('header span').textContent=category;
  note.querySelector('small').textContent=String(index+1).padStart(2,'0')+' / '+String(thumbs.length).padStart(2,'0');
  note.querySelector('h3').textContent=main.alt;
  note.querySelector('p').textContent=copy;
 }
 thumbs.forEach((t,i)=>t.onclick=()=>select(i));
 album.querySelectorAll('.photo-info button').forEach((b,i)=>b.onclick=()=>select(index+(i?1:-1)));
 album.addEventListener('keydown',e=>{
  if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();select(index+(e.key==='ArrowLeft'?-1:1))}
 });
 stage.ontouchstart=e=>start=e.touches.length===1?e.touches[0]:null;
 stage.ontouchend=e=>{
  if(!start||stage.classList.contains('enlarged'))return;
  const p=e.changedTouches[0],dx=p.clientX-start.clientX;
  if(Math.abs(dx)>Math.max(36,Math.abs(p.clientY-start.clientY)))select(index+(dx<0?1:-1));
  start=null;
 };
 document.querySelector(album.id==='photos'?'.f5':album.id==='development'?'.f2':album.id==='contest'?'.f6':'.f1').addEventListener('click',e=>select(Number(e.target.closest('[data-photo]')?.dataset.photo||0)),true);
 select(0);
}
