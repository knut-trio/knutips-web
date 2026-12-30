package com.knutips.notice;

import java.util.List;
import java.util.Objects;
import java.util.stream.Stream;

// 공지를 모으는 학교 게시판. DEPT_ 는 학과 게시판이고, 뒤의 숫자는 학교 게시판 번호다
public enum NoticeBoard {

	ACADEMIC("BBSMSTR_000000000055"), GENERAL("BBSMSTR_000000000059"), SCHOLARSHIP("BBSMSTR_000000000060"),
	EVENT("BBSMSTR_000000000061"),
	// 충주생활관
	DORMITORY("BBSMSTR_000000000141"),
	// 채용정보와 취업지원 안내
	RECRUIT("BBSMSTR_000000000173"), CAREER("BBSMSTR_000000000179"),

	DEPT_1156("BBSMSTR_000000001156", "AI로봇공학과"),
	DEPT_360("BBSMSTR_000000000360", "AI소프트웨어학과"),
	DEPT_550("BBSMSTR_000000000550", "IT응용융합학과"),
	DEPT_592("BBSMSTR_000000000592", "간호학과"),
	DEPT_1052("BBSMSTR_000000001052", "건설방재융합공학과"),
	DEPT_319("BBSMSTR_000000000319", "건축공학과"),
	DEPT_328("BBSMSTR_000000000328", "건축학과"),
	DEPT_437("BBSMSTR_000000000437", "경영학과"),
	DEPT_451("BBSMSTR_000000000451", "국제무역학과"),
	DEPT_219("BBSMSTR_000000000219", "기계공학과"),
	DEPT_1501("BBSMSTR_000000001501", "나노메디컬공학부"),
	DEPT_285("BBSMSTR_000000000285", "나노화학소재공학과"),
	DEPT_269("BBSMSTR_000000000269", "도시·교통공학전공"),
	DEPT_1503("BBSMSTR_000000001503", "드론공학전공"),
	DEPT_534("BBSMSTR_000000000534", "물리치료학과"),
	DEPT_1147("BBSMSTR_000000001147", "미디어&콘텐츠학과"),
	DEPT_1139("BBSMSTR_000000001139", "바이오메디컬융합학과"),
	DEPT_281("BBSMSTR_000000000281", "반도체신소재공학과"),
	DEPT_1054("BBSMSTR_000000001054", "복지·경영학과"),
	DEPT_259("BBSMSTR_000000000259", "사회기반공학전공"),
	DEPT_458("BBSMSTR_000000000458", "사회복지학과"),
	DEPT_301("BBSMSTR_000000000301", "산업경영공학과"),
	DEPT_337("BBSMSTR_000000000337", "산업디자인학과"),
	DEPT_528("BBSMSTR_000000000528", "생명공학과"),
	DEPT_1184("BBSMSTR_000000001184", "스마트철도교통공학과"),
	DEPT_1053("BBSMSTR_000000001053", "스포츠복지학과"),
	DEPT_478("BBSMSTR_000000000478", "스포츠산업학과"),
	DEPT_472("BBSMSTR_000000000472", "스포츠의학과"),
	DEPT_518("BBSMSTR_000000000518", "식품공학과"),
	DEPT_523("BBSMSTR_000000000523", "식품영양학과"),
	DEPT_304("BBSMSTR_000000000304", "안전공학과"),
	DEPT_1181("BBSMSTR_000000001181", "안전융합공학과"),
	DEPT_376("BBSMSTR_000000000376", "영어영문학과"),
	DEPT_495("BBSMSTR_000000000495", "유아교육학과"),
	DEPT_544("BBSMSTR_000000000544", "유아특수교육학과"),
	DEPT_446("BBSMSTR_000000000446", "융합경영학과"),
	DEPT_463("BBSMSTR_000000000463", "음악학과"),
	DEPT_538("BBSMSTR_000000000538", "응급구조학과"),
	DEPT_1351("BBSMSTR_000000001351", "이차전지공학과"),
	DEPT_222("BBSMSTR_000000000222", "자동차공학과"),
	DEPT_235("BBSMSTR_000000000235", "전기공학과"),
	DEPT_244("BBSMSTR_000000000244", "전자공학과"),
	DEPT_385("BBSMSTR_000000000385", "중국어학과"),
	DEPT_557("BBSMSTR_000000000557", "철도경영·물류학과"),
	DEPT_572("BBSMSTR_000000000572", "철도운전시스템공학과"),
	DEPT_580("BBSMSTR_000000000580", "철도인프라공학과"),
	DEPT_584("BBSMSTR_000000000584", "철도전기정보공학과"),
	DEPT_576("BBSMSTR_000000000576", "철도차량시스템공학과"),
	DEPT_342("BBSMSTR_000000000342", "커뮤니케이션디자인학과"),
	DEPT_352("BBSMSTR_000000000352", "컴퓨터공학과"),
	DEPT_390("BBSMSTR_000000000390", "한국어문학과"),
	DEPT_226("BBSMSTR_000000000226", "항공·기계설계전공"),
	DEPT_483("BBSMSTR_000000000483", "항공서비스학과"),
	DEPT_487("BBSMSTR_000000000487", "항공운항학과"),
	DEPT_402("BBSMSTR_000000000402", "행정정보융합학과"),
	DEPT_397("BBSMSTR_000000000397", "행정학과"),
	DEPT_277("BBSMSTR_000000000277", "화공생물공학과"),
	DEPT_264("BBSMSTR_000000000264", "환경공학전공");

	// 공지를 모으는 게시판이 없는 학과. 학생이 자기 학과로 고를 수는 있다 (2026년 12월 학교 홈페이지의 학부안내)
	private static final List<String> WITHOUT_BOARD = List.of("AI데이터공학부", "건설환경도시교통공학부", "바이오융합전공", "배터리산업전공",
			"시스템반도체전공", "자유전공학부", "창의융합학부", "철도데이터사이언스전공", "철도인공지능전공", "항공모빌리티학부");

	private final String code;

	private final String department;

	NoticeBoard(String code) {
		this(code, null);
	}

	NoticeBoard(String code, String department) {
		this.code = code;
		this.department = department;
	}

	// 학생이 고를 수 있는 학과 이름
	static List<String> departments() {
		Stream<String> withBoard = Stream.of(values()).map(NoticeBoard::getDepartment).filter(Objects::nonNull);
		return Stream.concat(withBoard, WITHOUT_BOARD.stream()).sorted().toList();
	}

	// 학교 전체 게시판이면 null 이다
	public String getDepartment() {
		return department;
	}

	// 학교 전체 공지는 누구나, 학과 공지는 그 학과 학생만 본다
	public boolean isFor(String studentDepartment) {
		return department == null
				|| studentDepartment != null && normalize(studentDepartment).equals(normalize(department));
	}

	// 다른 학과 학생도 학과 이름을 쓰고 물으면 그 학과 공지를 찾아 준다
	public boolean isNamedIn(String question) {
		return department != null && normalize(question).contains(normalize(department));
	}

	// "철도경영·물류학과"를 "철도경영 물류학과"로도 쓴다
	private static String normalize(String text) {
		return text.replaceAll("[\\s·&]", "");
	}

	String listPath(int page) {
		return "/cop/bbs/" + code + "/selectBoardList.do?pageIndex=" + page;
	}

	String noticePath(long id) {
		return "/cop/bbs/" + code + "/selectBoardArticle.do?nttId=" + id;
	}

}
