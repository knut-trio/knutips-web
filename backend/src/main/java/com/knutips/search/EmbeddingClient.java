package com.knutips.search;

import java.time.Duration;
import java.util.List;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

// 글을 뜻이 담긴 숫자 묶음(벡터)으로 바꾼다. 뜻이 비슷한 글은 숫자도 비슷하다
@Component
@EnableConfigurationProperties(AiProperties.class)
class EmbeddingClient {

	// 처음 부를 때는 모델을 메모리에 올리느라 오래 걸린다
	private static final Duration TIMEOUT = Duration.ofMinutes(1);

	private final RestClient restClient;

	private final String model;

	EmbeddingClient(AiProperties properties) {
		JdkClientHttpRequestFactory requestFactory = new JdkClientHttpRequestFactory();
		requestFactory.setReadTimeout(TIMEOUT);
		this.restClient = RestClient.builder().baseUrl(properties.baseUrl()).requestFactory(requestFactory).build();
		this.model = properties.embeddingModel();
	}

	List<float[]> embed(List<String> texts) {
		return restClient.post()
			.uri("/api/embed")
			.contentType(MediaType.APPLICATION_JSON)
			.body(new Request(model, texts))
			.retrieve()
			.body(Response.class)
			.embeddings();
	}

	private record Request(String model, List<String> input) {
	}

	private record Response(List<float[]> embeddings) {
	}

}
