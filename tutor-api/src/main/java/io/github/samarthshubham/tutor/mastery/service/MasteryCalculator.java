package io.github.samarthshubham.tutor.mastery.service;

import java.math.BigDecimal;
import java.math.MathContext;
import java.math.RoundingMode;
import java.util.List;

final class MasteryCalculator {
  private static final BigDecimal WEIGHT = new BigDecimal("0.3");

  private MasteryCalculator() {}

  static BigDecimal calculate(List<BigDecimal> scores) {
    BigDecimal mastery = scores.getFirst().movePointLeft(2);
    for (var score : scores.subList(1, scores.size())) {
      BigDecimal change = score.movePointLeft(2).subtract(mastery).multiply(WEIGHT);
      mastery = mastery.add(change, MathContext.DECIMAL128);
    }
    return mastery.setScale(3, RoundingMode.HALF_UP);
  }
}
