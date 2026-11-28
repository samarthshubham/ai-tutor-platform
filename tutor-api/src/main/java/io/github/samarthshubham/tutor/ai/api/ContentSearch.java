package io.github.samarthshubham.tutor.ai.api;

import java.util.List;

public interface ContentSearch {

  List<ContentChunk> search(SearchQuery query);
}
