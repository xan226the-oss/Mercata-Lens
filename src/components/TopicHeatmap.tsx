/**
 * TopicHeatmap: topic × sentiment intensity matrix (2026-12-04).
 *
 * The ranked table answers "which topic is most negative" but not "where does
 * positive feedback concentrate". Scanning 19 rows of three numbers each to
 * find the shape of the whole distribution is slow. This matrix keeps the same
 * 19 topics and the same three sentiments, but encodes magnitude as cell
 * intensity so clusters read at a glance.
 *
 * Presentational only: counts come from summarizeAspects, identical to the
 * table. Cell colour is a magnitude aid — every cell still prints its count,
 * so nothing is conveyed by colour alone. Counts are not additive across
 * topics or sentiments, and the matrix makes no market claim.
 */

import type { CSSProperties, ReactElement } from "react";

export interface HeatmapTopic {
  topic: string;
  group: string;
  en: string;
  reviewCount: number;
  positive: number;
  negative: number;
  neutral: number;
}

interface TopicHeatmapProps {
  topics: readonly HeatmapTopic[];
  zh: boolean;
}

const SENTIMENTS: Array<{ key: "positive" | "negative" | "neutral"; zh: string; en: string }> = [
  { key: "positive", zh: "正面", en: "Positive" },
  { key: "negative", zh: "负面", en: "Negative" },
  { key: "neutral", zh: "中性", en: "Neutral" },
];

/** Highest single cell count; the intensity scale is shared across all cells. */
function peak(topics: readonly HeatmapTopic[]): number {
  return topics.reduce((max, row) => Math.max(max, row.positive, row.negative, row.neutral), 0);
}

/** 0–1 intensity; a shared scale so equal counts look equal everywhere. */
function intensity(value: number, max: number): number {
  return max === 0 ? 0 : value / max;
}

/** Keep rows in taxonomy group order so related topics stay adjacent. */
function groupRows(topics: readonly HeatmapTopic[]): Array<{ group: string; rows: HeatmapTopic[] }> {
  const groups: Array<{ group: string; rows: HeatmapTopic[] }> = [];
  for (const row of topics) {
    const existing = groups.find((entry) => entry.group === row.group);
    if (existing) existing.rows.push(row);
    else groups.push({ group: row.group, rows: [row] });
  }
  return groups;
}

export function TopicHeatmap({ topics, zh }: TopicHeatmapProps): ReactElement {
  const max = peak(topics);
  const groups = groupRows(topics);
  const t = (cn: string, en: string) => (zh ? cn : en);

  return (
    <section className="topic-heatmap" data-testid="topic-heatmap" aria-labelledby="topic-heatmap-title">
      <div className="section-heading">
        <span className="section-kicker">{t("分布视图", "Distribution view")}</span>
        <h3 id="topic-heatmap-title">{t("主题 × 情感强度矩阵", "Topic × sentiment intensity matrix")}</h3>
        <p>
          {t(
            "深色表示该主题在该情感下的评论更多。所有单元格使用同一强度刻度，数字为涉及的去重评论数；跨主题或跨情感不可相加。",
            "Darker cells mean more reviews for that topic and sentiment. Every cell shares one intensity scale and prints its own count of unique reviews; counts are not additive across topics or sentiments.",
          )}
        </p>
      </div>
      <div className="topic-heatmap__scroll">
        <table className="topic-heatmap__table">
          <caption className="topic-heatmap__caption">
            {t("每个主题在三种情感下的评论数", "Review counts per topic across the three sentiments")}
          </caption>
          <thead>
            <tr>
              <th scope="col">{t("主题组 / 标签", "Group / topic")}</th>
              {SENTIMENTS.map((sentiment) => (
                <th key={sentiment.key} scope="col">
                  {t(sentiment.zh, sentiment.en)}
                </th>
              ))}
              <th scope="col">{t("涉及评论", "Reviews")}</th>
            </tr>
          </thead>
          <tbody>
            {groups.flatMap((entry) => [
              <tr key={`group:${entry.group}`} className="topic-heatmap__group-row">
                <th scope="rowgroup" colSpan={5}>
                  {entry.group}
                </th>
              </tr>,
              ...entry.rows.map((row) => (
                <tr key={row.topic}>
                  <th scope="row">{zh ? row.topic : row.en}</th>
                  {SENTIMENTS.map((sentiment) => {
                    const value = row[sentiment.key];
                    return (
                      <td
                        key={sentiment.key}
                        className={`topic-heatmap__cell topic-heatmap__cell--${sentiment.key}`}
                        style={{ "--cell-intensity": intensity(value, max).toFixed(3) } as CSSProperties}
                      >
                        <span className="topic-heatmap__count">{value}</span>
                      </td>
                    );
                  })}
                  <td className="topic-heatmap__total">{row.reviewCount}</td>
                </tr>
              )),
            ])}
          </tbody>
        </table>
      </div>
      <p className="topic-heatmap__legend">
        <span className="topic-heatmap__scale" aria-hidden="true">
          <span className="topic-heatmap__scale-step" style={{ "--cell-intensity": "0" } as CSSProperties} />
          <span className="topic-heatmap__scale-step" style={{ "--cell-intensity": "0.5" } as CSSProperties} />
          <span className="topic-heatmap__scale-step" style={{ "--cell-intensity": "1" } as CSSProperties} />
        </span>
        {t(`0 → ${max} 条评论（同一刻度）`, `0 → ${max} reviews (one shared scale)`)}
        {" · "}
        {t("空白不代表中性或没有问题。", "Blank is not neutral or problem-free.")}
      </p>
    </section>
  );
}
