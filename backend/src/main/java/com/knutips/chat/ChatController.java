package com.knutips.chat;

import java.time.LocalDate;
import java.time.ZoneId;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.client.RestClientException;
import org.springframework.web.server.ResponseStatusException;

import com.knutips.search.SearchController.SearchRequest;

@RestController
@RequestMapping("/api/chat")
public class ChatController {

	private final ChatService chatService;

	public ChatController(ChatService chatService) {
		this.chatService = chatService;
	}

	@PostMapping
	public ChatAnswer chat(@RequestBody SearchRequest request) {
		request.requireQuestion();
		try {
			return chatService.answer(request.question(), request.student(), LocalDate.now(ZoneId.of("Asia/Seoul")));
		}
		catch (RestClientException e) {
			throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "AI 에 연결하지 못했다", e);
		}
	}

}
