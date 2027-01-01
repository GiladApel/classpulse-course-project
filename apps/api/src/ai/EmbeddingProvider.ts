/** Text as vectors of unit length, so a dot product is the cosine similarity. */
export interface EmbeddingProvider {
  /** One vector per text, in order. Questions and documents are embedded differently. */
  embed(texts: string[], as: 'document' | 'question'): Promise<number[][]>;
}

export const unitVector = (v: number[]): number[] => {
  const length = Math.hypot(...v);
  return length === 0 ? v : v.map((x) => x / length);
};
