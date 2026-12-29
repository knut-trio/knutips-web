package com.knutips.ai;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * @param baseUrl Ollama 주소
 * @param embeddingModel 글의 뜻을 숫자로 바꾸는 모델
 * @param chatModel 답을 쓰는 모델
 * @param minScore 질문과 이만큼은 가까워야 결과로 준다. 검색용 모델을 바꾸면 다시 정한다
 */
@ConfigurationProperties("knutips.ai")
public record AiProperties(String baseUrl, String embeddingModel, String chatModel, double minScore) {
}
