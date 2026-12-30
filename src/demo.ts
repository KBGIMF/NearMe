import { type Place, type Category, demoPoint } from "./domain";
export const spots = [
  { label: "湖滨", point: demoPoint() },
  { label: "武林广场", point: demoPoint(340, 2070) },
  { label: "南山路", point: demoPoint(-150, -2100) },
];
const sample: [
  string,
  string,
  Category,
  number,
  number,
  number,
  string,
  string,
][] = [
  [
    "桂花咖啡 · 湖滨店",
    "湖滨路 18 号",
    "咖啡",
    -256,
    192,
    0,
    "下次想去坐靠窗的位置，下午三点的阳光刚刚好。",
    "微信",
  ],
  [
    "白屿美术馆",
    "东坡路 62 号",
    "展览",
    420,
    310,
    1,
    "白色拱门好出片，记得看看二楼的摄影展。",
    "小红书",
  ],
  [
    "巷口小笼",
    "长生路 9 号",
    "美食",
    300,
    -470,
    2,
    "本地朋友推荐的蟹粉小笼，早点去不用排队。",
    "抖音",
  ],
  [
    "柳岸码头",
    "湖滨路南段",
    "拍照",
    -426,
    -440,
    3,
    "傍晚六点，等一艘划进落日的船。",
    "小红书",
  ],
  [
    "林间书房",
    "平海路 73 号",
    "书店",
    760,
    -70,
    4,
    "有一整面旅行书架，适合慢慢逛。",
    "微信",
  ],
  [
    "小巷面馆",
    "庆春街 7 号",
    "美食",
    105,
    805,
    5,
    "试试雪菜笋片面，加一份煎蛋。",
    "抖音",
  ],
  [
    "青苔茶室",
    "南山路 23 号",
    "咖啡",
    -81,
    -878,
    6,
    "抹茶蛋糕和手冲是绝配。",
    "小红书",
  ],
  [
    "银杏小巷",
    "思鑫巷 13 号",
    "拍照",
    -415,
    957,
    7,
    "秋天再来一次，拍黄色的叶子。",
    "微信",
  ],
  [
    "湖光艺术空间",
    "延安路 186 号",
    "展览",
    998,
    721,
    8,
    "收藏了很久的水彩特展。",
    "小红书",
  ],
  [
    "桂花咖啡 · 武林店",
    "武林路 8 号",
    "咖啡",
    382,
    2250,
    0,
    "有一张很长的木桌。",
    "微信",
  ],
  ["南山画廊", "南山路 108 号", "展览", 116, -2290, 8, "周末看展。", "手动"],
  [
    "一叶茶铺",
    "南山路 39 号",
    "咖啡",
    -331,
    -2010,
    6,
    "桂花乌龙，少糖。",
    "小红书",
  ],
];
// Tags for legacy demo records are only supplied when the original seed is still identifiable.
export function withDemoTags(places: Place[]) {
  const original = new Map(seed().map((place) => [place.id, place]));
  return places.map((place) => {
    const match = original.get(place.id);
    if (
      !match ||
      place.tags !== undefined ||
      place.name !== match.name ||
      place.sources[0]?.id !== match.sources[0].id
    )
      return place;
    return { ...place, tags: match.tags };
  });
}
export function seed(): Place[] {
  return sample.map(
    ([name, address, category, x, y, photo, reason, platform], i) => {
      const at = new Date(Date.now() - (i + 2) * 86400000).toISOString();
      return {
        id: "d" + i,
        name,
        city: "杭州",
        address,
        category,
        photo,
        tags: [
          ["适合独处", "周末"],
          ["雨天", "周末"],
          ["早餐"],
          ["日落", "散步"],
          ["适合独处", "雨天"],
          ["午餐"],
          ["下午茶"],
          ["散步"],
          ["雨天"],
          ["周末"],
          ["周末"],
          ["下午茶"],
        ][i],
        point: demoPoint(x, y),
        note: "",
        visited: i === 8 ? at : null,
        sources: [
          { id: "s" + i, platform, reason, at, url: "", excerpt: name },
        ],
      };
    },
  );
}
