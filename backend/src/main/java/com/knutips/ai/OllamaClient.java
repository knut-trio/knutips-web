package com.knutips.ai;

import java.time.Duration;
import java.util.List;
import java.util.Map;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

// 이 컴퓨터에서 도는 AI(Ollama)를 부른다
@Component
@EnableConfigurationProperties(AiProperties.class)
public class OllamaClient {

	// 처음 부를 때는 모델을 메모리에 올리느라 오래 걸린다
	private static final Duration TIMEOUT = Duration.ofMinutes(2);

	// AI 가 한 번에 읽을 수 있는 길이(토큰). 기본값은 짧아서 자료의 앞부분이 잘린다
	private static final int CONTEXT_LENGTH = 16_384;

	private final RestClient restClient;

	private final AiProperties properties;

	OllamaClient(AiProperties properties) {
		JdkClientHttpRequestFactory requestFactory = new JdkClientHttpRequestFactory();
		requestFactory.setReadTimeout(TIMEOUT);
		this.restClient = RestClient.builder().baseUrl(properties.baseUrl()).requestFactory(requestFactory).build();
		this.properties = properties;
	}

	// 글을 뜻이 담긴 숫자 묶음(벡터)으로 바꾼다. 뜻이 비슷한 글은 숫자도 비슷하다
	public List<float[]> embed(List<String> texts) {
		return post("/api/embed", new EmbedRequest(properties.embeddingModel(), texts), EmbedResponse.class)
			.embeddings();
	}

	/**
	 * @param schema 답의 모양(JSON Schema). AI 는 이 모양의 JSON 으로만 답한다
	 */
	public String chat(String instructions, String message, Map<String, Object> schema) {
		ChatRequest request = new ChatRequest(properties.chatModel(),
				List.of(new Message("system", instructions), new Message("user", message)), schema, false, false,
				// 같은 질문에는 되도록 같은 답을 하게 한다
				Map.of("temperature", 0, "num_ctx", CONTEXT_LENGTH));
		return post("/api/chat", request, ChatResponse.class).message().content();
	}

	private <T> T post(String path, Object request, Class<T> responseType) {
		return restClient.post()
			.uri(path)
			.contentType(MediaType.APPLICATION_JSON)
			.body(request)
			.retrieve()
			.body(responseType);
	}

	private record EmbedRequest(String model, List<String> input) {
	}

	private record EmbedResponse(List<float[]> embeddings) {
	}

	private record ChatRequest(String model, List<Message> messages, Map<String, Object> format, boolean stream,
			boolean think, Map<String, Object> options) {
	}

	private record ChatResponse(Message message) {
	}

	private record Message(String role, String content) {
	}

}
