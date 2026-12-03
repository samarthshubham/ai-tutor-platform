package io.github.samarthshubham.tutor.ai.generation;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.within;

import io.github.samarthshubham.tutor.ai.embedding.CosineSimilarity;
import org.junit.jupiter.api.Test;

class CosineSimilarityTest {

  @Test
  void comparesKnownDirectionsIndependentlyOfLength() {
    assertThat(CosineSimilarity.between(new float[] {2, 0}, new float[] {5, 0})).isEqualTo(1);
    assertThat(CosineSimilarity.between(new float[] {1, 0}, new float[] {-1, 0})).isEqualTo(-1);
    assertThat(CosineSimilarity.between(new float[] {1, 0}, new float[] {0, 1})).isZero();
    assertThat(CosineSimilarity.between(new float[] {1, 0}, new float[] {3, 4}))
        .isCloseTo(0.6, within(0.00001));
    assertThat(CosineSimilarity.between(new float[] {1, 0}, new float[] {0, 0})).isZero();
  }

  @Test
  void rejectsMismatchedDimensions() {
    assertThatThrownBy(() -> CosineSimilarity.between(new float[] {1}, new float[] {1, 2}))
        .isInstanceOf(IllegalArgumentException.class);
  }
}
