import type { Category } from "./domain";
export type Draft = {
  name: string;
  city: string;
  address: string;
  category: Category;
  tags?: string[];
  platform: string;
  reason: string;
  url: string;
};
export const blank = (platform = "手动"): Draft => ({
  name: "",
  city: "",
  address: "",
  category: "其他",
  platform,
  reason: "",
  url: "",
});
export function classify(name: string): Category {
  if (/咖啡|茶室|茶铺|cafe|coffee/i.test(name)) return "咖啡";
  if (/展|美术|博物|画廊|艺术/.test(name)) return "展览";
  if (/面馆|小笼|餐|饭|食|酒楼|甜品|火锅|烧烤|菜馆|料理|小吃/.test(name))
    return "美食";
  if (/书店|书房|书屋/.test(name)) return "书店";
  if (/码头|桥|公园|巷|摄影|景区/.test(name)) return "拍照";
  return "其他";
}
export function parseScreenshots(pages: string[], prior = "") {
  return pages.flatMap((page, i) => {
    if (!page.trim()) return [];
    return parse(page, true).map((row) => ({
      ...row,
      url: row.url || (pages.length === 1 ? prior : ""),
      platform:
        pages.length > 1 ? row.platform + " · 图 " + (i + 1) : row.platform,
    }));
  });
}
export function parse(text: string, screenshot = false): Draft[] {
  const url = (
    text.match(/https?:\/\/[^\s，。；！、<>”【】]+/i)?.[0] || ""
  ).replace(/[）。，！]+$/, "");
  const platform = /小红书|xhslink|xiaohongshu/i.test(text)
    ? "小红书"
    : /美团|meituan|mt\.cn|dp\.meituan\.com/i.test(text)
      ? "美团"
      : /大众点评|dianping|dpurl/i.test(text)
        ? "大众点评"
        : /抖音|douyin/i.test(text)
          ? "抖音"
          : /微信|weixin/i.test(text)
            ? "微信"
            : /amap\.com/.test(text)
              ? "高德地图"
              : screenshot
                ? "截图"
                : "粘贴";
  const base = () => ({ ...blank(platform), url });
  const cleaned = text
    .replace(
      /(?:^|\n)\s*(?:【(?:美团|小红书|大众点评)】|我在(?:美团|大众点评)发现了?(?:一家)?|分享店铺[:：]?)/g,
      "\n",
    )
    .replace(/[ \t][-—][^\n]{0,90}\|\s*小红书[^\n]*/g, "")
    .replace(
      /^[^\n]{0,120}发布了(?:一篇|一条)笔记[，,]?\s*快来看吧[！!]?/gm,
      "",
    )
    .replace(
      /(?:^|\n)\s*(?:来自)?(?:小红书|美团|大众点评)(?:分享)?\s*(?=\n|$)/g,
      "\n",
    )
    .replace(
      /(?:打开小红书|复制链接|复制后打开|点击查看详情|长按复制|快来看看|分享给你|点击打开美团).*/g,
      "",
    )
    .replace(/https?:\/\/[^\s，。；！、<>”【】]+/gi, "")
    .replace(/(复制[此本这]|打开[【「]?(小红书|抖音)|点击链接|分享自).*/g, "")
    .replace(/([\u3400-\u9fff])\s+(?=[\u3400-\u9fff])/g, (m, c) =>
      m.includes("\n") ? m : c,
    );
  const cityPattern =
    /杭州|上海|北京|成都|广州|南京|深圳|苏州|武汉|重庆|天津|西安|厦门|青岛|长沙|福州|宁波|无锡|昆明|合肥|郑州|济南|大连|哈尔滨|南昌|沈阳|泉州|温州|三亚|珠海|香港|澳门|[\u4e00-\u9fa5]{2,4}(?=市)/;
  let city = "";
  const out: Draft[] = [];
  for (let line of cleaned.split(/[\n；;①②③④⑤⑥⑦⑧⑨⑩]+/)) {
    line = line
      .replace(/^\s*(?:\d{1,2}[、.．)）:：]|\d{1,2}\s+|[📍⭐•\-*#])+\s*/u, "")
      .trim();
    if (!line) continue;
    const last = out.at(-1);
    if (last && /^(地址|位置|📍)|(?:路|街|巷)\d+号/u.test(line)) {
      if (!last.city) last.city = line.match(cityPattern)?.[0] || "";
      last.address = line.replace(/^(地址|位置|📍)[:：]?/u, "").slice(0, 240);
      continue;
    }
    if (last && /^(推荐|理由|备注|下次|想|记得)/.test(line)) {
      last.reason = line.replace(/^(推荐|理由|备注)[:：]/, "").slice(0, 1500);
      continue;
    }
    const match = line.match(cityPattern)?.[0];
    if (match) city = match;
    line = line
      .replace(cityPattern, "")
      .replace(/^市/, "")
      .replace(
        /^.*?那家|^(?:微信|小红书|抖音|美团|大众点评|店名|名称|湖滨|推荐|打卡|探店)[:：\s]*/,
        "",
      )
      .trim();
    const [first, ...tail] = line.split(/[，,。|｜！!：:]/);
    const name = first
      .replace(/^[【「《]|[】」》]$/g, "")
      .trim()
      .slice(0, 240);
    if (!name || /攻略|合集|必去|收藏清单|周末探店|复制口令|^周末$/.test(name))
      continue;
    if (last && screenshot && classify(name) === "其他" && name.length > 15) {
      last.reason = (last.reason + line).slice(0, 1500);
      continue;
    }
    out.push({
      ...base(),
      name,
      city,
      category: classify(name),
      reason: tail.join("，").trim().slice(0, 1500),
    });
    if (out.length === 20) break;
  }
  return out.length ? out : [base()];
}
