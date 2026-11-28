package io.github.samarthshubham.tutor.ai.rag;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.knuddels.jtokkit.Encodings;
import com.knuddels.jtokkit.api.EncodingType;
import org.junit.jupiter.api.Test;

class MarkdownChunkerTest {

  private final MarkdownChunker chunker = new MarkdownChunker(100);

  @Test
  void chunksStayInTheirSectionAndRepeatItsHeadingWithinTheLimit() {
    String first = "# Plants\n" + "Plants convert sunlight into energy. ".repeat(80);
    String second = "Water\n-----\n" + "Water moves through roots. ".repeat(80);
    var encoding = Encodings.newLazyEncodingRegistry().getEncoding(EncodingType.CL100K_BASE);

    var chunks = chunker.split(first + "\n\n" + second);
    assertThat(chunks)
        .hasSizeGreaterThan(4)
        .allSatisfy(chunk -> {
          assertThat(encoding.countTokensOrdinary(chunk)).isLessThanOrEqualTo(100);
          if (chunk.startsWith("# Plants\n")) {
            assertThat(chunk).doesNotContain("Water moves");
          } else {
            assertThat(chunk).startsWith("Water\n-----\n").doesNotContain("Plants convert");
          }
        });
  }

  @Test
  void preservesPreambleHeadingsAndCodeFences() {
    assertThat(chunker.split("Intro\n\n## Cells\n\n```\n# Code\n```\n\n## End"))
        .containsExactly("Intro", "## Cells\n```\n# Code\n```", "## End");
    assertThat(chunker.split(" \n\n ")).isEmpty();
  }

  @Test
  void keepsUnicodeWholeAndTrimsOverlongHeadings() {
    var encoding = Encodings.newLazyEncodingRegistry().getEncoding(EncodingType.CL100K_BASE);
    String heading = "## " + "Life ".repeat(120);
    var chunks = chunker.split(heading + "\n\n" + " 🌿🌱漢字 ".repeat(120));
    assertThat(chunks)
        .hasSizeGreaterThan(3)
        .allSatisfy(chunk -> {
          assertThat(chunk).startsWith("## Life ").doesNotContain("\uFFFD");
          assertThat(encoding.countTokensOrdinary(chunk)).isLessThanOrEqualTo(100);
        });
  }

  @Test
  void reservesEnoughSpaceForHeadingAndContent() {
    assertThatThrownBy(() -> new MarkdownChunker(32)).isInstanceOf(IllegalArgumentException.class);
  }
}
