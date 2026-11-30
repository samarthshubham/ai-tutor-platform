package io.github.samarthshubham.tutor.mastery.service;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.util.Arrays;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class MasteryCalculatorTest {
  @ParameterizedTest
  @CsvSource({"80, 0.800", "80 40, 0.680", "80 90, 0.830", "62.34 39.75 87.16, 0.650"})
  void calculatesWeightedMastery(String scores, BigDecimal expected) {
    var grades = Arrays.stream(scores.split(" ")).map(BigDecimal::new).toList();
    assertThat(MasteryCalculator.calculate(grades)).isEqualByComparingTo(expected);
  }

  @ParameterizedTest
  @CsvSource({"0.399, BEGINNING", "0.40, DEVELOPING", "0.749, DEVELOPING", "0.75, SECURE"})
  void classifiesTheStoredMastery(double mastery, MasteryResponse.Band expected) {
    assertThat(MasteryResponse.Band.forMastery(mastery)).isEqualTo(expected);
  }
}
