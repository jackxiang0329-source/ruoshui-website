export const needsCurrentSources = (question: string) =>
  !/(?:不要|无需|禁止|别)\s*(?:联网|上网|搜索网页)|(?:without|do not) (?:browse|search the web)/i.test(
    question
  ) &&
  (/最新|实时|现行|目前的|现在的|截至|新闻分析[：:]|现任|\b(?:latest|current|breaking news|right now|as of now)\b/i.test(
    question
  ) ||
    /(?:今日|今天|近期|最近|本周|本月|目前|现在|20\d{2}年).{0,28}(?:发布|更新|新闻|公告|比赛|政策|版本|考试|论文|价格|天气|比分|是谁|发生了什么|有什么|还有)/i.test(
      question
    ) ||
    /\b(?:today|recent|this week|this month|20\d{2})\b.{0,40}\b(?:news|release|update|announce|price|weather|score|paper|happen|policy)/i.test(
      question
    ))
