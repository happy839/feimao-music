/** 演示曲库。歌名、歌词都是为本项目写的，音频由程序合成，不是商业歌曲。 */

import type { LyricLine } from '../../../shared/types';

export interface DemoLyric extends LyricLine {
  translation?: string;
}

export const DEMO_SECONDS = 40;

export interface DemoTrack {
  id: string;
  title: string;
  artist: string;
  album: string;
  seed: number;
  palette: [string, string];
  lyrics: DemoLyric[];
}

function lines(texts: string[], translations: string[] = []): DemoLyric[] {
  return texts.map((text, index) => ({
    time: index * 5,
    text,
    translation: translations[index] || undefined,
  }));
}

export const DEMO_TRACKS: DemoTrack[] = [
  {
    id: 'fm-night',
    title: '晚风邮局',
    artist: '林小北',
    album: '城市夜航',
    seed: 11,
    palette: ['#ff6a3d', '#3a1d16'],
    lyrics: lines(
      [
        '信箱在风里轻轻响',
        '我把今天折成一张纸',
        '地址只写到街角',
        '晚风会替我送到',
        '如果月亮还亮着',
        '你就当它读过一遍',
        '未写完的那一行',
        '留到明天再寄',
      ],
      [
        'The mailbox hums softly in the wind',
        'I fold today into a sheet of paper',
        'The address only reaches the corner',
        'The evening wind will carry it',
        'If the moon is still bright',
        'Let it read the letter once',
        'The line I did not finish',
        'Can be sent tomorrow',
      ],
    ),
  },
  {
    id: 'fm-cat',
    title: '橘猫步进',
    artist: '飞猫室内乐',
    album: '窗台',
    seed: 27,
    palette: ['#f0c27a', '#3a2a14'],
    lyrics: lines([
      '橘猫踩着窗台的拍子',
      '阳光在地板上排队',
      '尾巴画出一个圈',
      '灰尘也跟着跳舞',
      '碗空了也不着急',
      '它先把影子踩醒',
      '飞猫说慢一点',
      '这一步就刚刚好',
    ]),
  },
  {
    id: 'fm-rain',
    title: '雨停在星期二',
    artist: '南风信箱',
    album: '天气备忘',
    seed: 42,
    palette: ['#7eb6ff', '#1a2433'],
    lyrics: lines([
      '雨把星期二按了暂停',
      '伞在门口滴着水',
      '我数到第三滴就停了',
      '云层开始松手',
      '街道重新学会反光',
      '邮箱里没有新信',
      '可是空气是干净的',
      '适合把歌再听一遍',
    ]),
  },
  {
    id: 'fm-moon',
    title: '月亮便利店',
    artist: '陈屿',
    album: '夜里打烊',
    seed: 63,
    palette: ['#d7c4f2', '#2a2140'],
    lyrics: lines([
      '便利店的灯比月亮晚关',
      '货架上剩下最后一瓶汽水',
      '店员把招牌翻到背面',
      '夜里开始打烊',
      '我站在自动门中间',
      '听冰箱轻轻哼歌',
      '找零的声音很轻',
      '像一句没说完的晚安',
    ]),
  },
  {
    id: 'fm-cloud',
    title: '云端回信',
    artist: '小满乐队',
    album: '缓慢飞行',
    seed: 80,
    palette: ['#8fd0c6', '#16302c'],
    lyrics: lines([
      '云把信折进航线里',
      '窗口起了一层雾',
      '我写下慢一点',
      '回信跟着气流走',
      '座椅轻轻震动',
      '像远处的鼓点',
      '城市变成细小的灯',
      '我们还在原来的歌里',
    ]),
  },
  {
    id: 'fm-harbor',
    title: '港口灯塔',
    artist: '海盐',
    album: '潮汐记',
    seed: 99,
    palette: ['#ff8f6b', '#3a2018'],
    lyrics: lines([
      '灯塔一闪一闪地对表',
      '船影在雾里排队',
      '潮水把脚步声带走',
      '留下盐的味道',
      '我把外套拉链拉高',
      '听缆绳碰着码头',
      '下一班船还没到',
      '灯已经先亮了',
    ]),
  },
  {
    id: 'fm-spring',
    title: '春日站台',
    artist: '顾青',
    album: '未寄出',
    seed: 120,
    palette: ['#f2a0b5', '#3a1824'],
    lyrics: lines([
      '站台的风带着花瓣',
      '广播把站名读得很慢',
      '车票还停在口袋里',
      '列车灯从弯道过来',
      '轮子敲出一串轻拍',
      '有人把围巾举高',
      '我把没寄出的句子',
      '放进这一班的风里',
    ]),
  },
  {
    id: 'fm-soda',
    title: '星子汽水',
    artist: '阿禾',
    album: '夏夜摊',
    seed: 144,
    palette: ['#c6e08b', '#243016'],
    lyrics: lines([
      '瓶盖打开就像一颗星',
      '气泡往上排队',
      '摊主把灯串调暗一档',
      '夏夜才刚刚开始',
      '冰碰着杯壁唱歌',
      '邻居的收音机跟着哼',
      '糖是甜的，风是凉的',
      '这一口刚好到副歌',
    ]),
  },
];

export function findDemoTrack(id: string): DemoTrack | undefined {
  return DEMO_TRACKS.find((track) => track.id === id);
}
