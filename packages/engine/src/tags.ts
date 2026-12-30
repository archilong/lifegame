export const TAG_GROUPS = ["edu", "job", "mar", "loc", "care", "hukou"] as const;
export const TAG_LABELS: Record<string, string> = {
  "edu:primary": "小学学历",
  "edu:junior": "初中学历",
  "edu:senior": "高中学历",
  "edu:college": "大学学历",
  "edu:master": "研究生学历",
  "job:none": "待业/无固定职业",
  "job:student": "在校学生",
  "job:farming": "务农",
  "job:factory": "工人/产业工人",
  "job:teacher": "教师/文教",
  "job:cadre": "公职/单位干部",
  "job:merchant": "经商/个体经营",
  "job:tech": "技术/专业岗位",
  "job:freelance": "灵活就业/零工",
  "job:retired": "退休",
  "career:factory": "曾做产业工人",
  "career:farming": "曾务农种田",
  "career:teacher": "曾站上讲台",
  "career:medical": "曾做医护工作",
  "career:tech": "曾做工程技术",
  "career:service": "曾做餐饮服务",
  "loc:local": "本地安居",
  "loc:urban": "城市扎根",
  "loc:migrant": "异乡漂泊",
  "loc:returned": "返乡发展",
  "mar:single": "未婚",
  "mar:married": "已婚",
  "mar:widowed": "丧偶",
  "mar:divorced": "离异",
  "care:children": "抚育子女",
  "care:elderly": "赡养老人",
  "care:both": "上有老下有小",
};
export function tagLabel(tag: string): string {
  return TAG_LABELS[tag] ?? tag.replace(/^flag:/, "");
}
export function applyTagChanges(
  currentTags: string[],
  setTags: string[],
  removeTags: string[],
): { tags: string[]; added: string[] } {
  const set = new Set(currentTags);
  for (const tag of removeTags) set.delete(tag);
  const added: string[] = [];
  for (const tag of setTags) {
    const prefix = tag.includes(":") ? tag.split(":")[0]! : null;
    if (prefix && (TAG_GROUPS as readonly string[]).includes(prefix)) {
      for (const existing of Array.from(set)) {
        if (existing.startsWith(`${prefix}:`) && existing !== tag) set.delete(existing);
      }
    }
    if (!set.has(tag)) {
      set.add(tag);
      added.push(tag);
    }
  }
  return { tags: Array.from(set).sort(), added };
}
