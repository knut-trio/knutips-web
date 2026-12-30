create table notice (
    id          bigint       not null primary key comment '학교 게시판의 글 번호(nttId)',
    board       varchar(20)  not null comment 'ACADEMIC(학사), GENERAL(일반), SCHOLARSHIP(장학)',
    title       varchar(500) not null,
    department  varchar(100) not null,
    posted_on   date         not null comment '등록일',
    starts_on   date         null comment '시행 시작일. 학사 공지에만 있다',
    ends_on     date         null comment '시행 마지막 날. 학사 공지에만 있다',
    content     mediumtext   not null comment '글자만 뽑은 본문. 그림이나 첨부만 있는 글은 비어 있다',
    attachments json         not null comment '첨부 파일 이름',
    index idx_notice_board_posted_on (board, posted_on)
);
