package io.github.samarthshubham.tutor.ai.embedding;

public final class CosineSimilarity {

  private CosineSimilarity() {}

  public static double between(float[] left, float[] right) {
    if (left.length != right.length) {
      throw new IllegalArgumentException("Embeddings must have the same dimension");
    }
    double dot = 0;
    double leftSquared = 0;
    double rightSquared = 0;
    for (int i = 0; i < left.length; i++) {
      dot += (double) left[i] * right[i];
      leftSquared += (double) left[i] * left[i];
      rightSquared += (double) right[i] * right[i];
    }
    if (leftSquared == 0 || rightSquared == 0) {
      return 0;
    }
    return Math.max(-1, Math.min(1, dot / Math.sqrt(leftSquared * rightSquared)));
  }
}
