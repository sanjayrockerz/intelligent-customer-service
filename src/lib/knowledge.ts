export type KnowledgeArticle = { id: string; title: string; body: string; category: string; tags: string[] };

export function retrieveEvidence(query: string, articles: KnowledgeArticle[], category?: string, limit = 3) {
  const terms = new Set(query.toLowerCase().match(/[a-z0-9]{3,}/g) ?? []);
  return articles.map((article) => {
    const words = `${article.title} ${article.body} ${article.tags.join(" ")}`.toLowerCase().match(/[a-z0-9]{3,}/g) ?? [];
    const matched = [...new Set(words.filter((word) => terms.has(word)))];
    const score = matched.length + (category === article.category ? 2 : 0);
    return { article, score, matched };
  }).filter((item) => item.score > 0).sort((a, b) => b.score - a.score || a.article.title.localeCompare(b.article.title)).slice(0, limit)
    .map(({ article, score, matched }) => ({ id: article.id, title: article.title, category: article.category, score, matchedTerms: matched, excerpt: article.body.slice(0, 420) }));
}
