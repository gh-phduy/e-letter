// Small presentational extensions to the preserved Maison invitation.
export function createHeroCurtains(jsx) {
  const { jsx: h, jsxs: hs } = jsx;
  return hs('div', {
    className: 'hero-curtain-stage',
    'aria-hidden': true,
    children: [
      h('div', { className: 'hero-curtain-light' }),
      h('canvas', { className: 'hero-curtain-canvas' }),
    ],
  });
}

export function createCountdown(jsx, remaining, copy) {
  const { jsx: h, jsxs: hs } = jsx;
  const units = [
    [remaining.days, copy.daysLabel],
    [remaining.hours, copy.hoursLabel],
    [remaining.minutes, copy.minutesLabel],
  ];
  return hs('section', {
    id: 'event-countdown',
    className: 'countdown-section',
    'aria-labelledby': 'countdown-title',
    children: [
      hs('header', {
        className: 'countdown-heading',
        children: [
          h('h2', {
            id: 'countdown-title',
            className: 'font-citadel',
            children: copy.countdownTitle,
          }),
          h('p', { children: copy.countdownSubtitle }),
        ],
      }),
      hs('div', {
        className: 'countdown-stage',
        children: [
          h('img', {
            src: './corporate/column-left.svg?v=2',
            alt: '',
            'aria-hidden': true,
            className: 'countdown-column countdown-column-left',
            loading: 'lazy',
          }),
          h('div', {
            className: 'countdown-clock',
            role: 'timer',
            'aria-label': `Còn ${remaining.days} ngày ${remaining.hours} giờ ${remaining.minutes} phút`,
            children: units.map(([value, label]) =>
              hs(
                'div',
                {
                  className: 'countdown-unit',
                  children: [
                    h('span', {
                      className: 'countdown-value',
                      children: String(value).padStart(2, '0'),
                    }),
                    h('span', {
                      className: 'countdown-label',
                      children: label,
                    }),
                  ],
                },
                label,
              ),
            ),
          }),
          h('p', {
            className: 'countdown-message',
            children: copy.countdownMessage,
          }),
          h('img', {
            src: './corporate/column-right.svg?v=2',
            alt: '',
            'aria-hidden': true,
            className: 'countdown-column countdown-column-right',
            loading: 'lazy',
          }),
        ],
      }),
    ],
  });
}

export function createDesktopNav(jsx, event) {
  const { jsx: h, jsxs: hs } = jsx;
  const links = [
    ['#anniversary', '7 Năm'],
    ['#our-journey-blocks', 'Hành trình'],
    ['#embroidered-timeline', 'Chương trình'],
    ['#event-details', 'Địa điểm'],
    ['#faq', 'Lưu ý'],
  ];
  return h('nav', {
    className: 'desktop-gala-nav',
    'aria-label': 'Điều hướng thư mời',
    children: hs('div', {
      className: 'desktop-gala-nav-inner',
      children: [
        hs('a', {
          href: '#top',
          className: 'desktop-gala-brand',
          onClick: (e) => {
            e.preventDefault();
            window.scrollTo({ top: 0, behavior: 'smooth' });
          },
          children: [
            h('img', {
              src: './corporate/crest.svg?v=2',
              alt: 'Acta',
              className: 'desktop-gala-brand-icon',
            }),
            hs('span', {
              className: 'desktop-gala-brand-text',
              children: [
                h('strong', { className: 'font-citadel', children: 'Đại tiệc 7 năm' }),
                h('small', { children: event.dateLabel }),
              ],
            }),
          ],
        }),
        h('div', {
          className: 'desktop-gala-links',
          children: links.map(([href, label]) =>
            h(
              'a',
              {
                href,
                className: 'desktop-gala-link',
                'data-nav-target': href.slice(1),
                children: label,
              },
              href,
            ),
          ),
        }),
        h('a', {
          href: '#rsvp',
          className: 'desktop-gala-cta',
          children: 'Phản hồi tham dự',
        }),
      ],
    }),
  });
}

export function createAnniversary(jsx, event) {
  const { jsx: h, jsxs: hs } = jsx;
  return hs('section', {
    id: 'anniversary',
    className: 'anniversary-section',
    'aria-labelledby': 'anniversary-title',
    children: [
      hs('div', {
        className: 'anniversary-medallion',
        'aria-label': 'Kỷ niệm 7 năm',
        children: [h('span', { children: '7' })],
      }),
      hs('div', {
        className: 'anniversary-editorial',
        children: [
          h('p', { className: 'anniversary-community', children: event.community }),
          h('h2', {
            id: 'anniversary-title',
            className: 'font-citadel',
            children: 'Kiến tạo & lan tỏa',
          }),
          h('p', {
            className: 'anniversary-message',
            children:
              'Bảy năm chung một hành trình, cùng kiến tạo và lan tỏa giá trị hạnh phúc.',
          }),
          h('p', {
            className: 'anniversary-invitation',
            children:
              'Một lời mời trở về bên những người đồng hành, nhìn lại chặng đường đã qua và cùng nâng ly cho những giá trị phía trước.',
          }),
          h('div', {
            className: 'anniversary-values',
            children: ['Hội tụ', 'Tôn vinh', 'Vươn tầm'].map((text) =>
              h('span', { children: text }, text),
            ),
          }),
        ],
      }),
    ],
  });
}

function icon(h, kind) {
  return h('svg', {
    viewBox: '0 0 24 24',
    width: 18,
    height: 18,
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.5,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': true,
    children:
      kind === 'map'
        ? h('path', {
            d: 'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0ZM12 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
          })
        : h('path', {
            d: 'M8 2v4m8-4v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z',
          }),
  });
}

export function createEventDetails(jsx, event) {
  const { jsx: h, jsxs: hs } = jsx;
  return h('section', {
    id: 'event-details',
    className: 'event-information',
    'aria-labelledby': 'event-details-title',
    children: hs('div', {
      className: 'event-card',
      children: [
        h('img', {
          src: './corporate/event-frame.svg',
          alt: '',
          'aria-hidden': true,
          className: 'event-card-frame',
          loading: 'lazy',
          decoding: 'async',
        }),
        hs('div', {
          className: 'event-card-copy',
          children: [
            hs('div', {
              className: 'event-card-when',
              children: [
                h('p', {
                  className: 'event-card-eyebrow',
                  children: 'Hẹn ngày hội ngộ',
                }),
                h('h2', {
                  id: 'event-details-title',
                  className: 'font-citadel',
                  children: 'Thời gian & địa điểm',
                }),
                h('p', {
                  className: 'event-card-date',
                  children: h('time', {
                    dateTime: event.startsAt,
                    children: event.dateLabel,
                  }),
                }),
                h('p', {
                  className: 'event-card-time',
                  children: 'Thứ Bảy · ' + event.timeLabel,
                }),
              ],
            }),
            h('span', { className: 'event-card-divider', 'aria-hidden': true }),
            hs('div', {
              className: 'event-card-where',
              children: [
                h('p', { className: 'event-card-venue', children: 'Gala' }),
                h('p', {
                  className: 'event-card-venue-type',
                  children: 'Trung tâm Hội nghị & Tiệc cưới',
                }),
                h('address', {
                  className: 'event-card-address',
                  children: event.address,
                }),
                hs('div', {
                  className: 'event-card-actions',
                  children: [
                    hs('a', {
                      href: event.mapsUrl,
                      target: '_blank',
                      rel: 'noopener noreferrer',
                      className: 'event-link event-link-primary',
                      onClick: (e) => {
                        e.preventDefault();
                        const url = event.mapsUrl;
                        const w = window.open(url, '_blank', 'noopener,noreferrer');
                        if (!w || w.closed) {
                          try {
                            window.top.location.href = url;
                          } catch {
                            window.location.href = url;
                          }
                        }
                      },
                      children: [icon(h, 'map'), 'Chỉ đường'],
                    }),
                    hs('a', {
                      href: event.calendarUrl,
                      download: 'Acta-7-nam-05-12-2026.ics',
                      className: 'event-link',
                      children: [icon(h, 'calendar'), 'Lưu lịch'],
                    }),
                  ],
                }),
                h('p', { className: 'event-card-note', children: event.theme }),
              ],
            }),
          ],
        }),
      ],
    }),
  });
}

export function createGalaFooter(jsx, event) {
  const { jsx: h, jsxs: hs } = jsx;
  return hs('footer', {
    className: 'gala-footer',
    children: [
      h('div', { className: 'gala-footer-crest', 'aria-hidden': true }),
      h('p', {
        className: 'gala-footer-closing',
        children: 'Hẹn gặp Quý vị tại Đêm Gala kỷ niệm 7 năm',
      }),
      h('h2', {
        className: 'gala-footer-title font-citadel',
        children: 'Đại tiệc 7 năm',
      }),
      h('p', {
        className: 'gala-footer-community',
        children: event.community + ' · Acta',
      }),
    ],
  });
}
