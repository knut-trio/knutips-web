package com.knutips.notice;

// 공지를 모으는 학교 게시판
public enum NoticeBoard {

	ACADEMIC("BBSMSTR_000000000055"), GENERAL("BBSMSTR_000000000059"), SCHOLARSHIP("BBSMSTR_000000000060");

	private final String code;

	NoticeBoard(String code) {
		this.code = code;
	}

	String listPath(int page) {
		return "/cop/bbs/" + code + "/selectBoardList.do?pageIndex=" + page;
	}

	String noticePath(long id) {
		return "/cop/bbs/" + code + "/selectBoardArticle.do?nttId=" + id;
	}

}
