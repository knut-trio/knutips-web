package com.knutips.chat;

import java.io.IOException;
import java.io.OutputStream;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Map;
import java.util.function.Consumer;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.client.RestClientException;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.mvc.method.annotation.StreamingResponseBody;

import com.knutips.chat.ChatService.Step;
import com.knutips.search.SearchController.SearchRequest;

import jakarta.servlet.http.HttpServletResponse;
import tools.jackson.databind.json.JsonMapper;

@RestController
@RequestMapping("/api/chat")
public class ChatController {

	private static final Logger log = LoggerFactory.getLogger(ChatController.class);

	private final ChatService chatService;

	private final JsonMapper jsonMapper;

	public ChatController(ChatService chatService, JsonMapper jsonMapper) {
		this.chatService = chatService;
		this.jsonMapper = jsonMapper;
	}

	@PostMapping
	public ChatAnswer chat(@RequestBody SearchRequest request) {
		request.requireQuestion();
		try {
			return answer(request, step -> {
			});
		}
		catch (RestClientException e) {
			throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "AI 에 연결하지 못했다", e);
		}
	}

	/**
	 * 답을 만드는 동안 지금 하는 일을 한 줄씩 보내고, 마지막 줄에 답을 보낸다. 중간에 실패하면 답 없이 끝난다.
	 */
	@PostMapping("/stream")
	public ResponseEntity<StreamingResponseBody> stream(@RequestBody SearchRequest request,
			HttpServletResponse response) {
		request.requireQuestion();
		StreamingResponseBody body = output -> {
			try {
				ChatAnswer answer = answer(request, step -> writeLine(output, response, Map.of("step", step)));
				writeLine(output, response, Map.of("answer", answer));
			}
			catch (RestClientException e) {
				log.warn("AI 에 연결하지 못했다", e);
			}
		};
		return ResponseEntity.ok()
			.contentType(MediaType.APPLICATION_NDJSON)
			// nginx 가 모아 두지 않고 바로 넘기게 한다
			.header("X-Accel-Buffering", "no")
			.body(body);
	}

	private ChatAnswer answer(SearchRequest request, Consumer<Step> onStep) {
		return chatService.answer(request.question(), request.student(), LocalDate.now(ZoneId.of("Asia/Seoul")),
				onStep);
	}

	private void writeLine(OutputStream output, HttpServletResponse response, Object line) {
		try {
			output.write((jsonMapper.writeValueAsString(line) + "\n").getBytes(StandardCharsets.UTF_8));
			// output.flush() 는 Spring 이 무시한다. 응답에 직접 말해야 바로 나간다
			response.flushBuffer();
		}
		catch (IOException e) {
			// 학생이 화면을 닫았다. 남은 일도 하지 않는다
			throw new UncheckedIOException(e);
		}
	}

}
