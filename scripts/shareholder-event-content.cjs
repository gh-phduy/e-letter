// Event facts transcribed from the user's poster; no detailed timetable invented.
module.exports = function applyEventContent(c, event, recipientName) {
  const set = (key, values) => Object.assign(c[key], values);
  const eventName = event.title + ' – ' + event.community;
  set('hero', {
    gettingMarried: 'Liên minh Cộng đồng\nAffiliate Thực Chiến',
    names: 'Đại tiệc\n7 năm',
    date: event.dateLabel,
    confirmAttendance: 'Kính mời Quý vị cùng hội ngộ',
    recipientLabel: 'Trân trọng kính mời',
    recipientName,
    motto: event.theme,
    meta: event.timeLabel + ' · ' + event.city,
  });
  set('invitation', {
    title:
      'Cùng hội tụ tại đại tiệc kỷ niệm 7 năm\nLiên minh Cộng đồng Affiliate Thực Chiến.',
  });
  set('welcome', {
    description:
      'Trân trọng kính mời Quý vị cùng hội ngộ tại ' + eventName + '.',
  });
  set('countdown', {
    title: 'Hẹn ngày hội ngộ',
    subtitle: event.dayLabel + ' · ' + event.timeLabel,
  });
  const journey = [
    {
      year: 'Hội tụ',
      title: 'Chung một hành trình',
      text: 'Bảy năm kết nối những người đồng hành trong Liên minh Cộng đồng Affiliate Thực Chiến.',
    },
    {
      year: 'Tri ân',
      title: 'Trân trọng đồng hành',
      text: 'Dành lời cảm ơn cho sự tin tưởng, gắn bó và những giá trị mỗi thành viên đã cùng vun đắp.',
    },
    {
      year: 'Tôn vinh',
      title: 'Lan tỏa giá trị',
      text: 'Cùng nhìn lại hành trình 7 năm kiến tạo và lan tỏa giá trị hạnh phúc.',
    },
    {
      year: 'Vươn tầm',
      title: 'Cùng hướng tương lai',
      text: 'Gặp gỡ, sẻ chia và nâng ly cho những kết nối bền lâu trên chặng đường phía trước.',
    },
  ];
  set('ourJourney', {
    title: 'Bảy năm đồng hành',
    subtitle: event.theme,
    events: journey,
  });
  set('ourStory', {
    journey: 'Hành trình 7 năm',
    title: 'Đồng hành',
    events: journey,
  });
  const programme = [
    {
      time: 'Phần I',
      title: 'Hội tụ',
      description: 'Đón tiếp, gặp gỡ và kết nối những người đồng hành.',
    },
    {
      time: 'Phần II',
      title: 'Khai tiệc',
      description: 'Chào mừng đại tiệc kỷ niệm 7 năm của cộng đồng.',
    },
    {
      time: 'Phần III',
      title: 'Nhìn lại',
      description: 'Chia sẻ hành trình kiến tạo và lan tỏa giá trị hạnh phúc.',
    },
    {
      time: 'Phần IV',
      title: 'Kết nối',
      description: 'Tri ân, tôn vinh và sẻ chia cùng những người đồng hành.',
    },
    {
      time: 'Giao lưu',
      title: 'Đồng hành',
      description: 'Gặp gỡ và chia sẻ những câu chuyện của cộng đồng.',
    },
    {
      time: 'Phần V',
      title: 'Nâng ly',
      description: 'Thưởng tiệc và cùng chúc mừng dấu mốc 7 năm.',
    },
    {
      time: 'Khép lại',
      title: 'Hẹn gặp',
      description: 'Lưu giữ những khoảnh khắc của ngày hội ngộ.',
    },
  ];
  set('dayProgram', {
    label: 'Khung chương trình dự kiến',
    title: 'Một ngày đáng nhớ',
    subtitle: event.dateLabel + ' · ' + event.timeLabel,
    events: programme,
  });
  set('details', {
    title: 'Thời gian & địa điểm',
    description: eventName,
    openMaps: 'Chỉ đường',
    addCalendar: 'Lưu lịch',
    ceremony: event.title,
    ceremonyLabel: event.title,
    ceremonyVenueName: event.venue,
    ceremonyAddress: event.address,
    receptionLabel: 'Đại tiệc 7 năm',
    receptionVenueName: event.venue,
    receptionAddress: event.address,
    parkingStreet: event.venue,
    parkingInfo: 'Thông tin gửi xe tại ',
    parkingExtra: ' sẽ được Ban tổ chức hướng dẫn.',
    arrivalTitle: 'Di chuyển & đón tiếp',
    breakfastLabel: 'Đón tiếp khách mời',
    breakfastDesc: 'Gặp gỡ và kết nối những người đồng hành.',
    parkingRestriction:
      'Vui lòng làm theo hướng dẫn đón tiếp và gửi xe tại địa điểm tổ chức.',
    carpoolNote: 'Quý vị chủ động sắp xếp di chuyển để thuận tiện tham dự.',
  });
  set('registry', {
    label: 'Dành cho khách mời',
    title: 'Lời hẹn hội ngộ',
    intro:
      'Một dấu mốc đặc biệt, một lời mời dành riêng cho những người đồng hành.',
    intro2: 'Cùng có mặt để làm nên một buổi tiệc ấm áp và đáng nhớ.',
    showDetails: 'Xem thông tin',
    hideDetails: 'Thu gọn',
    bankTitle: 'Thông tin buổi tiệc',
    bankNote: event.theme,
    bankFields: [
      { label: 'Ngày tổ chức', value: event.dayLabel },
      { label: 'Thời gian', value: event.timeLabel },
      { label: 'Địa điểm', value: event.venue },
    ],
  });
  set('gifts', {
    title: 'Đại tiệc 7 năm',
    sectionTitle: 'Một ngày đáng nhớ',
    sectionSubtitle: event.theme,
    description2: 'Cùng hội tụ và chúc mừng hành trình 7 năm của cộng đồng.',
    event1Title: 'Hội tụ',
    event1Desc: 'Gặp gỡ những người đồng hành.',
    event1Location: event.venue,
    event2Title: 'Tôn vinh',
    event2Desc: 'Trân trọng những giá trị cùng kiến tạo.',
    event2Location: event.venue,
    event3Title: 'Vươn tầm',
    event3Desc: 'Cùng hướng tới chặng đường phía trước.',
    event3Location: event.venue,
  });
  set('menu', {
    label: 'Đại tiệc kỷ niệm 7 năm',
    title: 'Cùng nâng ly',
    intro:
      'Nâng ly cho bảy năm đồng hành, cho những kết nối và giá trị hạnh phúc cùng lan tỏa.',
    courses: [
      {
        course: 'Hội tụ',
        name: 'Gặp gỡ',
        description:
          'Những câu chuyện được nối dài khi những người đồng hành cùng trở về bên nhau.',
      },
      {
        course: 'Tôn vinh',
        name: 'Tri ân',
        description:
          'Trân trọng mỗi sự gắn bó, mỗi đóng góp và những giá trị đã cùng vun đắp.',
      },
      {
        course: 'Vươn tầm',
        name: 'Nâng ly',
        description:
          'Chúc mừng dấu mốc 7 năm và cùng đón chờ những hành trình phía trước.',
      },
    ],
    note: 'Thực đơn chi tiết sẽ được cập nhật. Quý vị có thể ghi chú nhu cầu ăn uống trong phần phản hồi.',
  });
  set('dressCode', {
    description:
      'Gợi ý trang phục lịch thiệp, phù hợp với không gian đại tiệc. Sắc đỏ rượu, vàng champagne hoặc các gam trung tính sẽ hài hòa cùng buổi lễ.',
  });
  set('rsvp', {
    subtitle: 'Hẹn gặp tại đại tiệc',
    title: 'Phản hồi thư mời',
    confirmAttendance: 'Cùng nhau hội ngộ',
    deadline: event.dayLabel + ' · ' + event.timeLabel,
    fullName: 'Họ và tên khách mời *',
    attending: 'Quý vị dự kiến tham dự? *',
    thankYouDesc1: 'Cảm ơn Quý vị đã phản hồi thư mời.',
    thankYouDesc2: 'Trân trọng sự đồng hành của Quý vị.',
    thankYouVenue: event.venue,
    thankYouSignature: 'Ban tổ chức',
    addCalendar: 'Lưu lịch đại tiệc',
    cantAttendNote:
      'Nếu có thay đổi, Quý vị vui lòng thông báo lại với Ban tổ chức.',
    declineTitle: 'Trân trọng cảm ơn',
    declineDesc1: 'Cảm ơn Quý vị đã chia sẻ dự kiến tham dự.',
    declineDesc2:
      'Mong được đồng hành cùng Quý vị trong những hoạt động sắp tới.',
    companionsDescription:
      'Việc tham dự cùng người đi kèm thực hiện theo hướng dẫn của Ban tổ chức.',
  });
  set('accommodation', {
    label: 'Chuẩn bị cho ngày hội ngộ',
    title: 'Hẹn gặp tại Gala',
    intro:
      'Một vài thông tin để Quý vị chủ động sắp xếp trước khi đến với đại tiệc.',
    hotels: [
      {
        name: event.venueShort,
        tier: 'Không gian tổ chức',
        distance: '415 Hoàng Văn Thụ',
        description: event.venue + '. ' + event.address + '.',
        price: '',
        url: event.mapsUrl,
      },
      {
        name: event.timeLabel,
        tier: event.dateLabel,
        distance: 'Thứ Bảy',
        description:
          'Đại tiệc diễn ra từ 15:00 đến 21:00. Quý vị chủ động sắp xếp thời gian và di chuyển thuận tiện.',
        price: '',
        url: event.calendarUrl,
      },
      {
        name: 'Cùng nhau hội ngộ',
        tier: 'Trước buổi tiệc',
        distance: 'Phản hồi thư mời',
        description:
          'Kiểm tra tên trên thư mời và ghi chú nhu cầu hỗ trợ trong phần phản hồi.',
        price: '',
        url: '#rsvp',
      },
    ],
    bookLabel: 'Xem thông tin',
    note: 'Hội tụ – Tôn vinh – Vươn tầm. Hẹn gặp Quý vị tại đại tiệc.',
  });
  set('transport', {
    title: 'Đường đến hội ngộ',
    subtitle: event.city,
    cards: [
      {
        title: 'Điểm hẹn Gala',
        when: event.dateLabel,
        detail: '415 Hoàng Văn Thụ',
        note: 'Phường Tân Sơn Hòa, Thành phố Hồ Chí Minh. Sử dụng nút Chỉ đường tại phần thông tin địa điểm.',
      },
      {
        title: 'Sẵn sàng tham dự',
        when: event.timeLabel,
        detail: 'Đón tiếp tại địa điểm tổ chức',
        note: 'Quý vị vui lòng làm theo hướng dẫn đón tiếp và gửi xe của Ban tổ chức tại Gala.',
      },
    ],
  });
  set('thingsToDo', {
    label: 'Trước ngày đại tiệc',
    title: 'Sẵn sàng hội ngộ',
    intro: 'Một chút chuẩn bị để tận hưởng trọn vẹn ngày kỷ niệm 7 năm.',
    places: [
      {
        tag: 'Thư mời',
        name: 'Lời mời dành riêng',
        description: 'Kiểm tra thông tin trên thư mời và dự kiến tham dự.',
        distance: 'Phản hồi thư mời',
      },
      {
        tag: 'Lưu lịch',
        name: 'Giữ lời hẹn',
        description: event.dayLabel + ', từ 15:00 đến 21:00.',
        distance: '05.12.2026',
      },
      {
        tag: 'Di chuyển',
        name: 'Đến với Gala',
        description: event.address + '.',
        distance: 'Hẹn ngày hội ngộ',
      },
    ],
  });
  set('faq', {
    preTitle: 'Thông tin dành cho khách mời',
    title: 'Một vài lưu ý nhỏ',
    items: [
      {
        question: 'Đón tiếp và gửi xe tại Gala như thế nào?',
        answer:
          'Khu vực đón tiếp mở cửa từ 15:00 tại sảnh chính. Quý vị vui lòng làm theo hướng dẫn của đội ngũ điều phối và nhân viên bãi xe tại Gala để di chuyển thuận tiện.',
      },
      {
        question: 'Có thể đăng ký đi cùng người thân hoặc cộng sự không?',
        answer:
          'Thư mời được gửi đích danh nhằm đảm bảo sắp xếp chỗ ngồi chu đáo. Nếu có nhu cầu đi cùng khách mời bổ sung, Quý vị vui lòng ghi chú trong phần Phản hồi thư mời để Ban tổ chức xác nhận.',
      },
      {
        question: 'Nếu thay đổi kế hoạch tham dự thì cập nhật ra sao?',
        answer:
          'Quý vị có thể thông báo lại cho đầu mối Ban tổ chức Liên minh Cộng đồng Affiliate Thực Chiến trước ngày diễn ra sự kiện để được hỗ trợ kịp thời.',
      },
    ],
  });
  set('extras', {
    tagline:
      'Trân trọng kính mời\n' +
      recipientName +
      '\ncùng hội tụ tại đại tiệc kỷ niệm 7 năm\n' +
      event.community,
    countdownTitle: 'Hẹn ngày hội ngộ',
    countdownSubtitle: event.dayLabel,
    countdownMessage: event.message + '.\n' + event.theme + '.',
    journeyTitle: 'Bảy năm đồng hành',
    orderTitle: 'Một ngày đáng nhớ',
    orderSubtitle: event.theme,
    eventTitle: 'Thời gian & địa điểm',
    eventSubtitle: 'Hẹn ngày hội ngộ',
    ceremonyLabel: event.title,
    openMaps: 'Chỉ đường',
    addCalendar: 'Lưu lịch',
    orderEvents: [
      { title: event.title, phrase: event.venue },
      { title: event.theme, phrase: event.timeLabel },
    ],
  });
  set('footer', { forOurDay: event.theme });
};
