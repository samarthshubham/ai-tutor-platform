package io.github.samarthshubham.tutor.ai.rag;

import com.knuddels.jtokkit.Encodings;
import com.knuddels.jtokkit.api.Encoding;
import com.knuddels.jtokkit.api.EncodingType;
import com.knuddels.jtokkit.api.IntArrayList;
import java.util.ArrayList;
import java.util.List;
import org.commonmark.node.Heading;
import org.commonmark.node.Node;
import org.commonmark.node.SourceSpan;
import org.commonmark.parser.IncludeSourceSpans;
import org.commonmark.parser.Parser;
import org.springframework.ai.document.Document;
import org.springframework.ai.transformer.splitter.TokenTextSplitter;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
class MarkdownChunker {

  private static final int OVERLAP = 50;
  private final Encoding encoding =
      Encodings.newLazyEncodingRegistry().getEncoding(EncodingType.CL100K_BASE);
  private final Parser parser =
      Parser.builder().includeSourceSpans(IncludeSourceSpans.BLOCKS).build();
  private final int maxTokens;

  MarkdownChunker(@Value("${tutor.ai.indexing.chunk-size:400}") int maxTokens) {
    if (maxTokens < 64) {
      throw new IllegalArgumentException("Lesson chunk size must be at least 64");
    }
    this.maxTokens = maxTokens;
  }

  List<String> split(String markdown) {
    List<String> chunks = new ArrayList<>();
    String heading = "";
    int bodyStart = 0;
    for (Node block = parser.parse(markdown).getFirstChild();
        block != null;
        block = block.getNext()) {
      if (block instanceof Heading) {
        List<SourceSpan> spans = block.getSourceSpans();
        int start = spans.getFirst().getInputIndex();
        addSection(chunks, heading, markdown.substring(bodyStart, start));
        SourceSpan last = spans.getLast();
        bodyStart = last.getInputIndex() + last.getLength();
        heading = prefix(markdown.substring(start, bodyStart).strip());
      }
    }
    addSection(chunks, heading, markdown.substring(bodyStart));
    return chunks;
  }

  private void addSection(List<String> chunks, String heading, String text) {
    String body = text.strip();
    if (body.isEmpty()) {
      if (!heading.isEmpty()) {
        chunks.add(heading);
      }
      return;
    }
    String prefix = heading.isEmpty() ? "" : heading + "\n";
    int contentBudget = maxTokens - count(prefix);
    int overlapBudget = Math.min(OVERLAP, contentBudget / 3);
    int partBudget = contentBudget - overlapBudget;
    String overlap = "";
    for (String part : splitBody(body, partBudget)) {
      String candidate = prefix + overlap + part;
      chunks.add(count(candidate) <= maxTokens ? candidate : prefix + part);
      overlap = tail(part, overlapBudget);
    }
  }

  private List<String> splitBody(String body, int budget) {
    if (count(body) <= budget) {
      return List.of(body);
    }
    TokenTextSplitter splitter =
        TokenTextSplitter.builder()
            .withChunkSize(budget)
            .withMinChunkSizeChars(Math.min(100, budget))
            .withMinChunkLengthToEmbed(0)
            .build();
    try {
      List<String> parts =
          splitter.split(List.of(new Document(body))).stream().map(Document::getText).toList();
      if (parts.stream().allMatch(part -> count(part) <= budget)
          && withoutWhitespace(String.join("", parts)).equals(withoutWhitespace(body))) {
        return parts;
      }
    } catch (IndexOutOfBoundsException ignored) {
      // A token split may cut a multi-byte character and move the splitter's re-encoded cursor.
    }
    List<String> parts = new ArrayList<>();
    int start = 0;
    while (start < body.length()) {
      int end = start + prefixWithinBudget(body.substring(start), budget).length();
      String part = body.substring(start, end).strip();
      if (!part.isEmpty()) {
        parts.add(part);
      }
      start = end;
    }
    return parts;
  }

  private static String withoutWhitespace(String text) {
    return text.replaceAll("\\s+", "");
  }

  private String prefix(String heading) {
    return count(heading) <= maxTokens / 2
        ? heading
        : prefixWithinBudget(heading, maxTokens / 2).stripTrailing();
  }

  private String prefixWithinBudget(String text, int budget) {
    int lower = 1;
    int upper = text.codePointCount(0, text.length());
    while (lower < upper) {
      int mid = (lower + upper + 1) / 2;
      int end = text.offsetByCodePoints(0, mid);
      if (count(text.substring(0, end)) <= budget) {
        lower = mid;
      } else {
        upper = mid - 1;
      }
    }
    return text.substring(0, text.offsetByCodePoints(0, lower));
  }

  private String tail(String text, int overlap) {
    IntArrayList tokens = encoding.encodeOrdinary(text);
    for (int start = Math.max(0, tokens.size() - overlap); start < tokens.size(); start++) {
      String tail = decode(tokens, start, tokens.size());
      if (!tail.startsWith("\uFFFD")) {
        return tail.strip() + "\n";
      }
    }
    return "";
  }

  private int count(String text) {
    return encoding.countTokensOrdinary(text);
  }

  private String decode(IntArrayList tokens, int start, int end) {
    IntArrayList range = new IntArrayList(end - start);
    for (int i = start; i < end; i++) {
      range.add(tokens.get(i));
    }
    return encoding.decode(range);
  }
}
