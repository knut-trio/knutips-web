create table friend_profile (
    member_id       bigint      not null primary key,
    nickname        varchar(10) not null comment '친구에게 보일 이름. 구글 이름이 아니다. 다른 회원과 같아도 된다',
    show_department boolean     not null comment '친구에게 학과를 보여 줄지',
    foreign key (member_id) references member (id) on delete cascade
);

create table friend_invite (
    member_id  bigint      not null primary key comment '한 회원에 하나. 새로 만들면 앞의 QR 은 쓸 수 없다',
    code_hash  char(64) character set ascii collate ascii_bin not null unique comment 'QR 에 든 값을 SHA-256 으로 바꾼 것',
    expires_at datetime(6) not null,
    foreign key (member_id) references member (id) on delete cascade
);

create table friendship (
    id      bigint      not null auto_increment primary key comment '화면에는 회원 번호 대신 이 번호를 준다',
    low_id  bigint      not null comment '두 회원 중 번호가 작은 쪽. 한 쌍이 두 번 들어가지 않는다',
    high_id bigint      not null,
    made_at datetime(6) not null,
    unique (low_id, high_id),
    index idx_friendship_high_id (high_id),
    check (low_id < high_id),
    foreign key (low_id) references member (id) on delete cascade,
    foreign key (high_id) references member (id) on delete cascade
);
