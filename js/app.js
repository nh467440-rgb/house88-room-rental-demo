(() => {
  const DATA = window.HOUSE88_MOCK;
  const KEYS = {
    ROOMS: 'h88_demo_rooms',
    FAVS: 'h88_demo_favs',
    BOOKINGS: 'h88_demo_bookings',
    INVOICES: 'h88_demo_invoices',
    REPAIRS: 'h88_demo_repairs',
    AUTH: 'h88_demo_auth',
  };

  const readStore = (k, fallback) => {
    try {
      const raw = localStorage.getItem(k);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  };
  const writeStore = (k, v) => {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch {}
  };

  let rooms = readStore(KEYS.ROOMS, DATA.rooms);
  let favIds = readStore(KEYS.FAVS, [1]);
  let bookings = readStore(KEYS.BOOKINGS, DATA.initialBookings);
  let invoices = readStore(KEYS.INVOICES, DATA.initialInvoices);
  let repairs = readStore(KEYS.REPAIRS, DATA.initialRepairs);
  let currentUser = readStore(KEYS.AUTH, null); // { email, role: 'Admin' | 'Khachthue', name }

  let currentPage = 'home';
  let prevPage = 'home';
  let activeCategoryId = DATA.categories[0]?.id || 1;
  let activeRoomId = rooms[0]?.id || 1;
  let adminSection = 'overview';
  let tenantSection = 'dashboard';
  let chartInstances = [];

  const fmtVnd = (n) => Number(n || 0).toLocaleString('vi-VN');
  const calcInvoiceTotal = (inv) =>
    inv.tienPhong +
    Math.max(0, inv.chiSoDienMoi - inv.chiSoDienCu) * inv.donGiaDien +
    Math.max(0, inv.chiSoNuocMoi - inv.chiSoNuocCu) * inv.donGiaNuoc +
    (inv.phiDichVu || 0);

  const showToast = (msg) => {
    const el = document.getElementById('toastBanner');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('is-visible');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.classList.remove('is-visible'), 2800);
  };

  const destroyCharts = () => {
    chartInstances.forEach((c) => {
      try { c.destroy(); } catch {}
    });
    chartInstances = [];
  };

  // =========================================================================
  // NAVIGATION BETWEEN SHELLS (Public / Auth / Admin-Tenant Portal)
  // =========================================================================
  const goTo = (target, opts = {}) => {
    const publicShell = document.getElementById('publicShell');
    const authShell = document.getElementById('authShell');
    const portalShell = document.getElementById('portalShell');

    if (target === 'login') {
      publicShell.classList.remove('is-active');
      portalShell.classList.remove('is-active');
      authShell.classList.add('is-active');
      document.title = 'Đăng nhập - House88';
      window.scrollTo({ top: 0 });
      return;
    }

    if (target === 'admin-portal' || target === 'tenant-portal') {
      if (target === 'admin-portal' && currentUser?.role !== 'Admin') {
        currentUser = { email: 'admin@gmail.com', role: 'Admin', name: 'Admin' };
        writeStore(KEYS.AUTH, currentUser);
      }
      if (target === 'tenant-portal' && currentUser?.role !== 'Khachthue') {
        currentUser = { email: 'khach@gmail.com', role: 'Khachthue', name: 'Phạm Gia Huy' };
        writeStore(KEYS.AUTH, currentUser);
      }
      publicShell.classList.remove('is-active');
      authShell.classList.remove('is-active');
      portalShell.classList.add('is-active');
      if (opts.section) {
        if (currentUser.role === 'Admin') adminSection = opts.section;
        else tenantSection = opts.section;
      }
      renderPortal();
      window.scrollTo({ top: 0 });
      return;
    }

    // Public pages
    authShell.classList.remove('is-active');
    portalShell.classList.remove('is-active');
    publicShell.classList.add('is-active');

    if (currentPage !== target) prevPage = currentPage;
    currentPage = target;

    document.querySelectorAll('#publicShell [data-page]').forEach((el) => {
      el.classList.toggle('is-active', el.dataset.page === target);
    });
    document.querySelectorAll('.nav-menu [data-go]').forEach((el) => {
      el.classList.toggle('is-active', el.dataset.go === target);
    });

    const backWrap = document.getElementById('publicBackWrap');
    if (backWrap) backWrap.classList.toggle('d-none', target === 'home');

    renderNavbarActions();
    if (target === 'home') {
      document.title = 'Trang Chủ - House88';
      renderHomeRooms();
    } else if (target === 'category') {
      document.title = 'Danh mục phòng cho thuê - House88';
      renderCategoryBrowser();
    } else if (target === 'search') {
      document.title = 'Kết quả tìm kiếm - House88';
      renderSearchResults();
    } else if (target === 'privacy') {
      document.title = 'Quy định sử dụng - House88';
    } else if (target === 'details') {
      renderRoomDetails(activeRoomId);
    } else if (target === 'booking') {
      document.title = 'Yêu cầu thuê phòng - House88';
      renderBookingFlow(activeRoomId);
    } else if (target === 'favorites') {
      document.title = 'Phòng yêu thích - House88';
      renderFavorites();
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // =========================================================================
  // NAVBAR ACTIONS (_Navbar.cshtml)
  // =========================================================================
  const renderNavbarActions = () => {
    const wrap = document.getElementById('navbarActions');
    if (!wrap) return;

    const searchBtn = `
      <a href="#" class="btn-nav-search" data-go="search">
        <i class="fa-solid fa-magnifying-glass"></i>
        <span>Tìm kiếm</span>
      </a>
    `;

    if (!currentUser) {
      wrap.innerHTML = `
        ${searchBtn}
        <a href="#" class="btn-login" data-go="login">Đăng nhập</a>
        <a href="#" class="btn-register" data-go="login">Đăng ký</a>
      `;
    } else {
      const portalBtn =
        currentUser.role === 'Admin'
          ? `<a href="#" class="btn-nav-soft" id="navQuickBookings"><i class="fa-solid fa-clipboard-check"></i><span>Yêu cầu thuê</span></a>`
          : `<a href="#" class="btn-nav-soft" id="navQuickTenant"><i class="fa-solid fa-house-user"></i><span>Cổng khách thuê</span></a>`;

      wrap.innerHTML = `
        ${searchBtn}
        ${portalBtn}
        <div class="dropdown">
          <a class="btn-user-menu dropdown-toggle" href="#" role="button" data-bs-toggle="dropdown" aria-expanded="false">
            <span class="user-avatar-small"><i class="fa-solid fa-user"></i></span>
            <span class="user-name-text">${currentUser.email}</span>
          </a>
          <ul class="dropdown-menu dropdown-menu-end house-dropdown">
            <li><h6 class="dropdown-header user-dropdown-header">Xin chào, ${currentUser.email}</h6></li>
            <li><hr class="dropdown-divider"></li>
            ${
              currentUser.role === 'Admin'
                ? `<li><a class="dropdown-item" href="#" id="ddOpenAdmin"><i class="fa-solid fa-gears me-2"></i>Quản trị hệ thống</a></li>`
                : `<li><a class="dropdown-item" href="#" id="ddOpenTenant"><i class="fa-solid fa-house-user me-2"></i>Cổng khách thuê</a></li>`
            }
            <li><a class="dropdown-item" href="#" data-go="favorites"><i class="fa-solid fa-heart me-2"></i>Phòng yêu thích (${favIds.length})</a></li>
            <li><hr class="dropdown-divider"></li>
            <li><button type="button" class="dropdown-item text-danger" id="ddLogout"><i class="fa-solid fa-right-from-bracket me-2"></i>Đăng xuất</button></li>
          </ul>
        </div>
      `;

      document.getElementById('navQuickBookings')?.addEventListener('click', (e) => {
        e.preventDefault();
        goTo('admin-portal', { section: 'bookings' });
      });
      document.getElementById('navQuickTenant')?.addEventListener('click', (e) => {
        e.preventDefault();
        goTo('tenant-portal', { section: 'dashboard' });
      });
      document.getElementById('ddOpenAdmin')?.addEventListener('click', (e) => {
        e.preventDefault();
        goTo('admin-portal', { section: 'overview' });
      });
      document.getElementById('ddOpenTenant')?.addEventListener('click', (e) => {
        e.preventDefault();
        goTo('tenant-portal', { section: 'dashboard' });
      });
      document.getElementById('ddLogout')?.addEventListener('click', () => {
        currentUser = null;
        writeStore(KEYS.AUTH, null);
        renderNavbarActions();
        showToast('Đã đăng xuất.');
      });
    }

    wrap.querySelectorAll('[data-go]').forEach((el) => {
      el.addEventListener('click', (e) => {
        e.preventDefault();
        goTo(el.dataset.go);
      });
    });
  };

  // =========================================================================
  // PUBLIC HOME, CATEGORY, SEARCH, DETAILS, BOOKING, FAVORITES
  // =========================================================================
  const buildHomeRoomCard = (item) => `
    <a href="#" class="room-card" data-open-room="${item.id}">
      <div class="room-card__image">
        <img src="${item.images[0] || 'images/Tro.png'}" alt="${item.tieuDe}" loading="lazy" />
      </div>
      <div class="room-card__body">
        <div class="room-card__price">
          ${fmtVnd(item.gia)}
          <span>VNĐ/tháng</span>
        </div>
        <h3>${item.tieuDe}</h3>
      </div>
      <div class="room-card__footer">
        <span>Xem chi tiết</span>
        <i class="fas fa-arrow-right"></i>
      </div>
    </a>
  `;

  const bindRoomLinks = (container) => {
    container?.querySelectorAll('[data-open-room]').forEach((a) => {
      a.addEventListener('click', (e) => {
        e.preventDefault();
        activeRoomId = Number(a.dataset.openRoom);
        goTo('details');
      });
    });
  };

  const renderHomeRooms = () => {
    const grid = document.getElementById('homeRoomGrid');
    if (!grid) return;
    grid.innerHTML = rooms.map(buildHomeRoomCard).join('');
    bindRoomLinks(grid);
  };

  const renderCategoryBrowser = () => {
    const root = document.getElementById('categoryBrowserContainer');
    if (!root) return;
    const selectedCat = DATA.categories.find((c) => c.id === activeCategoryId) || DATA.categories[0];
    const list = rooms.filter((r) => r.categoryId === selectedCat.id);

    root.innerHTML = `
      <div class="category-browser-layout">
        <aside class="category-sidebar-v2">
          <div class="category-sidebar-card">
            <div class="category-sidebar-head">
              <h3>Danh mục</h3>
              <span>${DATA.categories.length} loại</span>
            </div>
            <div class="category-list-v2">
              ${DATA.categories
                .map(
                  (cat) => `
                <a href="#" class="category-link-v2 ${cat.id === selectedCat.id ? 'active' : ''}" data-pick-cat="${cat.id}">
                  <span class="category-link-icon"><i class="fas fa-building"></i></span>
                  <span class="category-link-text">
                    <strong>${cat.tenDanhMuc}</strong>
                    <small>${cat.moTa}</small>
                  </span>
                  <i class="fas fa-chevron-right category-link-arrow"></i>
                </a>
              `
                )
                .join('')}
            </div>
          </div>
        </aside>

        <main class="category-room-content-v2">
          <div class="category-room-head-v2">
            <div>
              <span class="section-label-v2">Danh sách phòng</span>
              <h2>${selectedCat.tenDanhMuc}</h2>
              <p>Có <strong>${list.length}</strong> phòng đang hiển thị trong danh mục này.</p>
            </div>
            <a href="#" class="btn-category-search-v2" id="catAdvBtn">
              <i class="fas fa-filter"></i> Lọc nâng cao
            </a>
          </div>
          <div class="category-room-grid-v2">
            ${list
              .map(
                (item) => `
              <article class="category-room-card-v2">
                <a href="#" class="category-room-image-v2" data-open-room="${item.id}">
                  <img src="${item.images[0] || 'images/Tro.png'}" alt="${item.tieuDe}" loading="lazy" />
                  <span class="category-room-status-v2 ${item.trangThai === 'DangXuLy' ? 'pending' : 'available'}">
                    ${item.trangThai === 'DangXuLy' ? 'Đang xử lý' : item.trangThai === 'DaChoThue' ? 'Đã thuê' : 'Còn phòng'}
                  </span>
                </a>
                <div class="category-room-body-v2">
                  <div class="category-room-price-v2">${fmtVnd(item.gia)} đ/tháng</div>
                  <h3><a href="#" data-open-room="${item.id}">${item.tieuDe}</a></h3>
                  <p class="category-room-meta-v2"><i class="fas fa-ruler-combined me-1"></i>${item.dienTich} m² · ${item.khuVuc}</p>
                </div>
              </article>
            `
              )
              .join('')}
          </div>
        </main>
      </div>
    `;

    root.querySelectorAll('[data-pick-cat]').forEach((a) => {
      a.addEventListener('click', (e) => {
        e.preventDefault();
        activeCategoryId = Number(a.dataset.pickCat);
        renderCategoryBrowser();
      });
    });
    document.getElementById('catAdvBtn')?.addEventListener('click', (e) => {
      e.preventDefault();
      document.getElementById('advCategory').value = String(selectedCat.id);
      goTo('search');
    });
    bindRoomLinks(root);
  };

  const renderSearchResults = () => {
    const kv = (document.getElementById('advKhuVuc')?.value || '').trim().toLowerCase();
    const cat = document.getElementById('advCategory')?.value || '';
    const gia = document.getElementById('advGia')?.value || '';
    const kw = (document.getElementById('advTuKhoa')?.value || '').trim().toLowerCase();

    const filtered = rooms.filter((r) => {
      if (kv && !r.khuVuc.toLowerCase().includes(kv) && !r.diaChi.toLowerCase().includes(kv)) return false;
      if (cat && String(r.categoryId) !== String(cat)) return false;
      if (kw && !`${r.tieuDe} ${r.diaChi} ${r.maPhong} ${r.khuVuc}`.toLowerCase().includes(kw)) return false;
      if (gia) {
        const [minS, maxS] = gia.split('-');
        const minP = Number(minS || 0);
        const maxP = maxS === 'max' ? Infinity : Number(maxS || Infinity);
        if (r.gia < minP || r.gia > maxP) return false;
      }
      return true;
    });

    const countEl = document.getElementById('searchResultCount');
    if (countEl) countEl.textContent = `Tìm thấy ${filtered.length} phòng phù hợp`;
    const grid = document.getElementById('searchResultGrid');
    if (!grid) return;

    if (filtered.length === 0) {
      grid.innerHTML = `
        <div class="empty-state">
          <div class="empty-state__icon"><i class="fas fa-house-circle-xmark"></i></div>
          <h3>Không tìm thấy phòng phù hợp</h3>
          <p>Thử thay đổi khu vực, mức giá hoặc từ khóa tìm kiếm khác.</p>
        </div>
      `;
    } else {
      grid.innerHTML = filtered.map(buildHomeRoomCard).join('');
      bindRoomLinks(grid);
    }
  };

  const renderRoomDetails = (roomId) => {
    const root = document.getElementById('detailsRoot');
    const room = rooms.find((r) => r.id === Number(roomId)) || rooms[0];
    if (!root || !room) return;
    document.title = `${room.tieuDe} - House88`;
    const isFav = favIds.includes(room.id);
    const tenChuTro = DATA.thongTinNhaTro.tenChuTro;

    root.innerHTML = `
      <div class="container py-5">
        <div class="details-layout">
          <div class="details-main">
            <div class="details-card overflow-hidden">
              <div class="room-gallery">
                <div id="roomImageCarousel" class="carousel slide" data-bs-ride="carousel">
                  <div class="carousel-inner">
                    ${room.images
                      .map(
                        (img, idx) => `
                      <div class="carousel-item ${idx === 0 ? 'active' : ''}">
                        <img src="${img}" class="d-block w-100" alt="Ảnh phòng ${room.tieuDe}" />
                      </div>
                    `
                      )
                      .join('')}
                  </div>
                  ${
                    room.images.length > 1
                      ? `
                    <button class="carousel-control-prev" type="button" data-bs-target="#roomImageCarousel" data-bs-slide="prev">
                      <span class="carousel-control-prev-icon" aria-hidden="true"></span>
                    </button>
                    <button class="carousel-control-next" type="button" data-bs-target="#roomImageCarousel" data-bs-slide="next">
                      <span class="carousel-control-next-icon" aria-hidden="true"></span>
                    </button>
                  `
                      : ''
                  }
                </div>
              </div>

              <div class="details-info">
                <div class="details-title-row">
                  <div>
                    <p class="details-label">Thông tin phòng trọ</p>
                    <h2 class="details-title">${room.tieuDe}</h2>
                  </div>
                  <button type="button" class="btn-favorite ${isFav ? 'active' : ''}" id="detailFavBtn" title="Lưu phòng yêu thích">
                    <i class="${isFav ? 'fas' : 'far'} fa-heart"></i>
                  </button>
                </div>

                <p class="details-price">${fmtVnd(room.gia)} <span>VNĐ / tháng</span></p>

                <div class="details-meta">
                  <span><i class="fas fa-ruler-combined"></i> ${room.dienTich} m²</span>
                  <span><i class="fas fa-tag"></i> ${room.categoryName}</span>
                  <span><i class="fas fa-circle-info"></i> ${room.trangThai === 'DangTrong' ? 'Đang trống' : room.trangThai === 'DangXuLy' ? 'Đang xử lý' : 'Đã cho thuê'}</span>
                </div>

                <div class="details-quick-facts">
                  <div class="details-fact"><span>Giá thuê</span><strong>${fmtVnd(room.gia)} đ</strong></div>
                  <div class="details-fact"><span>Tiền cọc</span><strong>${fmtVnd(room.tienCoc)} đ</strong></div>
                  <div class="details-fact"><span>Diện tích</span><strong>${room.dienTich} m²</strong></div>
                </div>
              </div>
            </div>

            <div class="details-card details-section">
              <div class="section-heading">
                <div class="section-icon"><i class="fas fa-align-left"></i></div>
                <div>
                  <h3>Mô tả chi tiết</h3>
                  <p>Thông tin mô tả, tiện ích và điều kiện thuê phòng</p>
                </div>
              </div>
              <div class="details-description">${room.moTa}</div>
            </div>

            <div class="details-card details-section">
              <div class="section-heading">
                <div class="section-icon"><i class="fas fa-concierge-bell"></i></div>
                <div>
                  <h3>Dịch vụ đi kèm</h3>
                  <p>Các dịch vụ đang áp dụng cho phòng trọ này</p>
                </div>
              </div>
              <div class="service-list">
                ${room.dichVu
                  .map(
                    (dv) => `
                  <div class="service-item">
                    <i class="fas fa-check-circle text-success me-2"></i>
                    <strong>${dv.ten}</strong>
                    <span class="text-muted d-block mt-1">${fmtVnd(dv.gia)} VNĐ / ${dv.donVi}</span>
                  </div>
                `
                  )
                  .join('')}
              </div>
            </div>

            <div class="details-card details-section">
              <div class="section-heading">
                <div class="section-icon"><i class="fas fa-star"></i></div>
                <div>
                  <h3>Đánh giá &amp; nhận xét</h3>
                  <p>Nhận xét của khách thuê về phòng trọ này</p>
                </div>
              </div>
              ${
                room.reviews.length > 0
                  ? `<div class="review-list">
                    ${room.reviews
                      .map(
                        (rv) => `
                      <div class="review-item">
                        <div class="review-avatar">${rv.ten.charAt(0).toUpperCase()}</div>
                        <div class="review-content">
                          <div class="review-header"><h5>${rv.ten}</h5><span>${rv.ngay}</span></div>
                          <div class="review-rating">${Array.from({ length: 5 }, (_, i) => `<i class="fas fa-star ${i < rv.rating ? 'active' : ''}"></i>`).join('')}</div>
                          <p>${rv.comment}</p>
                        </div>
                      </div>
                    `
                      )
                      .join('')}
                  </div>`
                  : `<div class="reviews-empty"><div class="reviews-empty-icon"><i class="far fa-comments"></i></div><h5>Chưa có đánh giá nào</h5><p>Hãy là người đầu tiên để lại nhận xét cho phòng trọ này.</p></div>`
              }
            </div>
          </div>

          <div class="details-sidebar">
            <div class="sidebar-card contact-card">
              <div class="contact-avatar">${tenChuTro.charAt(0).toUpperCase()}</div>
              <div class="contact-info">
                <h4>${tenChuTro}</h4>
                <p>Chủ nhà trọ</p>
              </div>

              <div class="contact-actions">
                <p class="details-deposit"><i class="fas fa-wallet me-1"></i>Cọc: ${fmtVnd(room.tienCoc)} VNĐ</p>
                <a href="tel:${DATA.thongTinNhaTro.soDienThoai}" class="btn-contact btn-phone">
                  <i class="fas fa-phone-alt"></i> Gọi điện
                </a>
                ${
                  room.trangThai === 'DangTrong'
                    ? `<a href="#" class="btn-contact btn-book" id="goToBookBtn">
                         <i class="fas fa-calendar-check"></i> Thuê phòng
                       </a>`
                    : room.trangThai === 'DangXuLy'
                    ? `<div class="room-unavailable"><i class="fas fa-clock me-1"></i> Phòng đang có yêu cầu chờ duyệt</div>`
                    : `<div class="room-unavailable"><i class="fas fa-info-circle me-1"></i> Phòng đã có người thuê</div>`
                }
              </div>
            </div>

            <div class="sidebar-card map-card">
              <div class="sidebar-card-title"><i class="fas fa-map-location-dot"></i>Địa chỉ nhà trọ</div>
              <div class="map-placeholder"><i class="fas fa-location-dot"></i><span>${room.diaChi}</span></div>
            </div>
          </div>
        </div>
      </div>
    `;

    document.getElementById('detailFavBtn')?.addEventListener('click', () => {
      if (favIds.includes(room.id)) favIds = favIds.filter((x) => x !== room.id);
      else favIds = [...favIds, room.id];
      writeStore(KEYS.FAVS, favIds);
      renderNavbarActions();
      renderRoomDetails(room.id);
      showToast(favIds.includes(room.id) ? 'Đã lưu phòng yêu thích!' : 'Đã bỏ khỏi yêu thích.');
    });

    document.getElementById('goToBookBtn')?.addEventListener('click', (e) => {
      e.preventDefault();
      goTo('booking');
    });
  };

  // =========================================================================
  // THUÊ PHÒNG & ĐẶT CỌC QR (Views/Tro/ThuePhong.cshtml)
  // =========================================================================
  const renderBookingFlow = (roomId) => {
    const root = document.getElementById('bookingFlowRoot');
    const room = rooms.find((r) => r.id === Number(roomId)) || rooms[0];
    if (!root || !room) return;

    root.innerHTML = `
      <div class="booking-flow-card">
        <div class="booking-flow-header">
          <div>
            <span class="booking-flow-eyebrow">Yêu cầu thuê phòng</span>
            <h1>${room.maPhong} - ${room.tieuDe}</h1>
            <p>Điền đầy đủ thông tin. Quét mã QR để chuyển tiền cọc trước, sau đó gửi yêu cầu để Admin kiểm tra và duyệt.</p>
          </div>
          <a href="#" class="btn-flow-back" id="bkBackToDetail"><i class="fa-solid fa-arrow-left"></i> Quay lại</a>
        </div>

        <div class="booking-flow-summary">
          <div><span>Giá thuê</span><strong>${fmtVnd(room.gia)} VNĐ/tháng</strong></div>
          <div><span>Tiền cọc yêu cầu</span><strong>${fmtVnd(room.tienCoc)} VNĐ</strong></div>
          <div><span>Trạng thái sau khi gửi</span><strong>Chờ Admin kiểm tra cọc</strong></div>
        </div>

        <div class="deposit-qr-card">
          <div class="deposit-qr-info">
            <span class="booking-flow-eyebrow">Thanh toán tiền cọc</span>
            <h3>Quét QR chuyển khoản tiền cọc</h3>
            <p>Vui lòng chuyển đúng số tiền và đúng nội dung để Admin dễ kiểm tra trước khi duyệt yêu cầu thuê phòng.</p>
            <div class="deposit-transfer-box">
              <div><span>Số tiền cọc</span><strong>${fmtVnd(room.tienCoc)} VNĐ</strong></div>
              <div><span>Nội dung chuyển khoản</span><strong>COC ${room.maPhong}</strong></div>
            </div>
          </div>
          <div class="deposit-qr-image-wrap">
            <img src="images/QR.jpg" alt="QR chuyển khoản tiền cọc" class="deposit-qr-image" />
          </div>
        </div>

        <form id="thuePhongForm" class="booking-flow-form">
          <div class="form-grid-2">
            <div class="form-group">
              <label>Họ tên người thuê</label>
              <input type="text" id="tpName" class="form-control" value="${currentUser?.name || ''}" placeholder="Nguyễn Văn A" required />
            </div>
            <div class="form-group">
              <label>Email</label>
              <input type="email" id="tpEmail" class="form-control" value="${currentUser?.email || ''}" placeholder="email@gmail.com" required />
            </div>
            <div class="form-group">
              <label>Số điện thoại</label>
              <input type="tel" id="tpPhone" class="form-control" placeholder="0901234567" required />
            </div>
            <div class="form-group">
              <label>Số CCCD</label>
              <input type="text" id="tpCCCD" class="form-control" placeholder="077204xxxxxx" required />
            </div>
          </div>
          <div class="form-group mt-3">
            <label>Ngày dự kiến nhận phòng</label>
            <input type="date" id="tpDate" class="form-control" value="${new Date(Date.now() + 86400000 * 3).toISOString().slice(0, 10)}" required />
          </div>
          <div class="d-flex justify-content-end gap-2 mt-4">
            <button type="submit" class="btn btn-primary px-4 py-2">
              <i class="fa-solid fa-paper-plane me-1"></i> Tôi đã chuyển cọc - Gửi yêu cầu thuê
            </button>
          </div>
        </form>
      </div>
    `;

    document.getElementById('bkBackToDetail')?.addEventListener('click', (e) => {
      e.preventDefault();
      goTo('details');
    });

    document.getElementById('thuePhongForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const d = document.getElementById('tpDate').value.split('-').reverse().join('/');
      const newBk = {
        id: Math.floor(100 + Math.random() * 900),
        troId: room.id,
        maPhong: room.maPhong,
        tieuDe: room.tieuDe,
        hoTen: document.getElementById('tpName').value.trim(),
        email: document.getElementById('tpEmail').value.trim(),
        soDienThoai: document.getElementById('tpPhone').value.trim(),
        soCCCD: document.getElementById('tpCCCD').value.trim(),
        ngayNhan: d,
        tienCoc: room.tienCoc,
        trangThai: 'ChoDuyet',
      };
      bookings = [newBk, ...bookings];
      rooms = rooms.map((r) => (r.id === room.id ? { ...r, trangThai: 'DangXuLy' } : r));
      writeStore(KEYS.BOOKINGS, bookings);
      writeStore(KEYS.ROOMS, rooms);
      showToast(`Đã gửi yêu cầu thuê ${room.maPhong}! Chuyển sang mục Admin -> Yêu cầu thuê phòng để kiểm tra & duyệt.`);
      goTo('details');
    });
  };

  const renderFavorites = () => {
    const grid = document.getElementById('favoritesGrid');
    if (!grid) return;
    const list = rooms.filter((r) => favIds.includes(r.id));
    grid.innerHTML =
      list.length > 0
        ? list.map(buildHomeRoomCard).join('')
        : `<div class="empty-state"><div class="empty-state__icon"><i class="far fa-heart"></i></div><h3>Chưa có phòng yêu thích</h3><p>Nhấn biểu tượng trái tim trong trang Chi tiết phòng để lưu lại.</p></div>`;
    bindRoomLinks(grid);
  };

  // =========================================================================
  // PORTAL SHELL (_AdminLayout.cshtml: Admin + Khách thuê)
  // =========================================================================
  const renderPortal = () => {
    destroyCharts();
    const isAdmin = currentUser?.role === 'Admin';
    document.getElementById('portalUserInitials').textContent = isAdmin ? 'AD' : 'KT';
    document.getElementById('portalUserName').textContent = currentUser?.email || 'admin@gmail.com';
    document.getElementById('portalUserRole').textContent = isAdmin ? 'Admin' : 'Khách thuê';

    const nav = document.getElementById('portalNavMenu');
    if (isAdmin) {
      document.title = 'Dashboard - House88';
      const items = [
        { key: 'overview', icon: 'fa-chart-line', label: 'Tổng quan & doanh thu' },
        { key: 'rooms', icon: 'fa-grip', label: 'Sơ đồ & quản lý phòng' },
        { key: 'invoices', icon: 'fa-hand-holding-dollar', label: 'Thu tiền & hóa đơn' },
        { key: 'bookings', icon: 'fa-clipboard-check', label: 'Yêu cầu thuê phòng' },
        { key: 'repairs', icon: 'fa-screwdriver-wrench', label: 'Yêu cầu sửa chữa' },
      ];
      nav.innerHTML = items
        .map(
          (i) => `
        <button type="button" class="admin-nav-item ${adminSection === i.key ? 'active' : ''}" data-admin-sec="${i.key}">
          <i class="fa-solid ${i.icon}"></i><span>${i.label}</span>
        </button>
      `
        )
        .join('');
      nav.querySelectorAll('[data-admin-sec]').forEach((b) => {
        b.addEventListener('click', () => {
          adminSection = b.dataset.adminSec;
          renderPortal();
        });
      });
      renderAdminSection();
    } else {
      document.title = 'Tổng quan của tôi - House88';
      const items = [
        { key: 'dashboard', icon: 'fa-chart-pie', label: 'Tổng quan của tôi' },
        { key: 'room', icon: 'fa-door-open', label: 'Phòng đang thuê' },
        { key: 'invoices', icon: 'fa-file-invoice-dollar', label: 'Hóa đơn của tôi' },
        { key: 'repairs', icon: 'fa-screwdriver-wrench', label: 'Yêu cầu sửa chữa' },
      ];
      nav.innerHTML = `<div class="admin-nav-group-title">Thông tin thuê phòng</div>` + items
        .map(
          (i) => `
        <button type="button" class="admin-nav-item ${tenantSection === i.key ? 'active' : ''}" data-tenant-sec="${i.key}">
          <i class="fa-solid ${i.icon}"></i><span>${i.label}</span>
        </button>
      `
        )
        .join('');
      nav.querySelectorAll('[data-tenant-sec]').forEach((b) => {
        b.addEventListener('click', () => {
          tenantSection = b.dataset.tenantSec;
          renderPortal();
        });
      });
      renderTenantSection();
    }
  };

  // =========================================================================
  // ADMIN SECTIONS (_Overview.cshtml, RoomStatus.cshtml, _Bookings.cshtml...)
  // =========================================================================
  const renderAdminSection = () => {
    const main = document.getElementById('portalMainContent');
    if (!main) return;

    const rentedCount = rooms.filter((r) => r.trangThai === 'DaChoThue').length;
    const availCount = rooms.filter((r) => r.trangThai === 'DangTrong').length;
    const procCount = rooms.filter((r) => r.trangThai === 'DangXuLy').length;
    const paidRev = invoices.filter((i) => i.trangThai === 'DaThanhToan').reduce((s, i) => s + calcInvoiceTotal(i), 0);
    const unpaidDebt = invoices.filter((i) => i.trangThai !== 'DaThanhToan').reduce((s, i) => s + calcInvoiceTotal(i), 0);
    const pendingInv = invoices.filter((i) => i.trangThai === 'ChoXacNhan').length;

    if (adminSection === 'overview') {
      main.innerHTML = `
        <div class="admin-dashboard-page">
          <div class="admin-overview-content compact-dashboard">
            <div class="stats-grid dashboard-clickable-stats dashboard-main-stats">
              <a class="stat-card stat-link" href="#" data-jump-sec="rooms">
                <div class="stat-icon stat-icon-success"><i class="fas fa-building"></i></div>
                <div class="stat-info"><h3>${rooms.length}</h3><p>Tổng phòng</p></div>
              </a>
              <a class="stat-card stat-link" href="#" data-jump-sec="rooms">
                <div class="stat-icon stat-icon-info"><i class="fas fa-user-check"></i></div>
                <div class="stat-info"><h3>${rentedCount}</h3><p>Khách đang thuê</p></div>
              </a>
              <a class="stat-card stat-link" href="#" data-jump-sec="invoices">
                <div class="stat-icon stat-icon-money"><i class="fas fa-hand-holding-dollar"></i></div>
                <div class="stat-info"><h3>${fmtVnd(paidRev)} đ</h3><p>Doanh thu tháng 11/2026</p></div>
              </a>
              <a class="stat-card stat-link" href="#" data-jump-sec="bookings">
                <div class="stat-icon stat-icon-warning"><i class="fas fa-hourglass-half"></i></div>
                <div class="stat-info"><h3>${bookings.filter((b) => b.trangThai === 'ChoDuyet').length + pendingInv}</h3><p>Chờ xác nhận</p></div>
              </a>
              <a class="stat-card stat-link" href="#" data-jump-sec="invoices">
                <div class="stat-icon stat-icon-danger"><i class="fas fa-triangle-exclamation"></i></div>
                <div class="stat-info"><h3>${fmtVnd(unpaidDebt)} đ</h3><p>Công nợ / chờ xử lý</p></div>
              </a>
              <a class="stat-card stat-link" href="#" data-jump-sec="rooms">
                <div class="stat-icon stat-icon-primary"><i class="fas fa-file-contract"></i></div>
                <div class="stat-info"><h3>1</h3><p>Hợp đồng sắp hết hạn</p></div>
              </a>
            </div>

            <div class="dashboard-grid dashboard-two-chart-grid">
              <div class="admin-card chart-card">
                <div class="admin-card-header">
                  <div class="admin-card-title-group">
                    <div class="admin-card-icon admin-card-icon-money"><i class="fas fa-chart-line"></i></div>
                    <div>
                      <h3>Biểu đồ doanh thu</h3>
                      <p>Doanh thu theo tháng trong năm 2026</p>
                    </div>
                  </div>
                </div>
                <div class="admin-card-body">
                  <div class="chart-wrapper large-chart"><canvas id="revenueChart"></canvas></div>
                </div>
              </div>

              <div class="admin-card chart-card">
                <div class="admin-card-header">
                  <div class="admin-card-title-group">
                    <div class="admin-card-icon admin-card-icon-primary"><i class="fas fa-chart-column"></i></div>
                    <div>
                      <h3>Biểu đồ số phòng</h3>
                      <p>Số phòng có hợp đồng hiệu lực theo 6 tháng gần nhất</p>
                    </div>
                  </div>
                </div>
                <div class="admin-card-body">
                  <div class="chart-wrapper large-chart"><canvas id="bookingChart"></canvas></div>
                  <div class="room-quick-links compact-room-status-links">
                    <a href="#" data-jump-sec="rooms">Trống: ${availCount}</a>
                    <a href="#" data-jump-sec="rooms">Xử lý: ${procCount}</a>
                    <a href="#" data-jump-sec="rooms">Đã thuê: ${rentedCount}</a>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      `;

      main.querySelectorAll('[data-jump-sec]').forEach((a) => {
        a.addEventListener('click', (e) => {
          e.preventDefault();
          adminSection = a.dataset.jumpSec;
          renderPortal();
        });
      });

      if (window.Chart) {
        const revCtx = document.getElementById('revenueChart');
        if (revCtx) {
          chartInstances.push(
            new window.Chart(revCtx, {
              type: 'line',
              data: {
                labels: ['T7/2026', 'T8/2026', 'T9/2026', 'T10/2026', 'T11/2026', 'T12/2026'],
                datasets: [{
                  label: 'Doanh thu (VNĐ)',
                  data: [3800000, 4100000, 4950000, 5200000, paidRev, paidRev + 3500000],
                  borderColor: '#10B981',
                  backgroundColor: 'rgba(16, 185, 129, 0.14)',
                  fill: true,
                  tension: 0.35,
                }],
              },
              options: { responsive: true, maintainAspectRatio: false },
            })
          );
        }
        const bkCtx = document.getElementById('bookingChart');
        if (bkCtx) {
          chartInstances.push(
            new window.Chart(bkCtx, {
              type: 'bar',
              data: {
                labels: ['T7/2026', 'T8/2026', 'T9/2026', 'T10/2026', 'T11/2026', 'T12/2026'],
                datasets: [{
                  label: 'Số phòng cho thuê',
                  data: [1, 1, 2, 2, rentedCount + 1, rentedCount + 2],
                  backgroundColor: '#2563EB',
                  borderRadius: 8,
                  maxBarThickness: 42,
                }],
              },
              options: { responsive: true, maintainAspectRatio: false },
            })
          );
        }
      }
      return;
    }

    if (adminSection === 'rooms') {
      main.innerHTML = `
        <div class="room-status-page">
          <div class="room-status-header">
            <div>
              <p class="room-status-label">House88 Admin</p>
              <h1 class="room-status-title"><i class="fa-solid fa-grip room-status-title-icon"></i>Sơ đồ tình trạng phòng</h1>
              <p class="room-status-subtitle">Theo dõi nhanh phòng trống, phòng đang có khách và phòng đang xử lý.</p>
            </div>
          </div>
          <div class="room-stat-grid">
            <div class="room-stat-card"><div class="room-stat-icon primary"><i class="fa-solid fa-building"></i></div><div><span>Tổng số phòng</span><strong>${rooms.length}</strong></div></div>
            <div class="room-stat-card"><div class="room-stat-icon success"><i class="fa-solid fa-door-open"></i></div><div><span>Phòng trống</span><strong>${availCount}</strong></div></div>
            <div class="room-stat-card"><div class="room-stat-icon danger"><i class="fa-solid fa-user-check"></i></div><div><span>Đã cho thuê</span><strong>${rentedCount}</strong></div></div>
          </div>
          <div class="admin-card mt-4">
            <div class="table-responsive">
              <table class="table admin-table align-middle">
                <thead><tr><th>Mã</th><th>Tên phòng</th><th>Danh mục</th><th>Giá thuê</th><th>Trạng thái</th><th class="text-end">Thao tác</th></tr></thead>
                <tbody>
                  ${rooms
                    .map(
                      (r) => `
                    <tr>
                      <td><strong>${r.maPhong}</strong></td>
                      <td>${r.tieuDe}</td>
                      <td>${r.categoryName}</td>
                      <td><strong>${fmtVnd(r.gia)} đ</strong></td>
                      <td>
                        <span class="admin-badge ${r.trangThai === 'DangTrong' ? 'success' : r.trangThai === 'DangXuLy' ? 'warning' : 'danger'}">
                          ${r.trangThai === 'DangTrong' ? 'Đang trống' : r.trangThai === 'DangXuLy' ? 'Đang xử lý' : 'Đã cho thuê'}
                        </span>
                      </td>
                      <td class="text-end">
                        <button type="button" class="btn btn-sm btn-outline-primary" data-toggle-r="${r.id}">
                          Đổi trạng thái
                        </button>
                      </td>
                    </tr>
                  `
                    )
                    .join('')}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      `;
      main.querySelectorAll('[data-toggle-r]').forEach((b) => {
        b.addEventListener('click', () => {
          const id = Number(b.dataset.toggleR);
          rooms = rooms.map((r) =>
            r.id === id ? { ...r, trangThai: r.trangThai === 'DangTrong' ? 'DaChoThue' : 'DangTrong' } : r
          );
          writeStore(KEYS.ROOMS, rooms);
          renderAdminSection();
          showToast('Đã cập nhật trạng thái phòng.');
        });
      });
      return;
    }

    if (adminSection === 'bookings') {
      main.innerHTML = `
        <div class="admin-dashboard-page">
          <div class="admin-page-header">
            <div>
              <h1 class="admin-page-title">Yêu cầu thuê phòng</h1>
              <p class="admin-page-subtitle">Tiếp nhận yêu cầu thuê phòng, kiểm tra tiền cọc QR và duyệt thành khách thuê chính thức.</p>
            </div>
          </div>
          <div class="admin-card">
            <div class="admin-card-header d-flex justify-content-between align-items-center">
              <div><h3>Yêu cầu thuê phòng</h3><p>Duyệt sau khi kiểm tra tiền cọc chuyển khoản ngân hàng.</p></div>
              <span class="admin-stat-pill">${bookings.length} yêu cầu</span>
            </div>
            <div class="table-responsive">
              <table class="table admin-table align-middle">
                <thead><tr><th>Mã</th><th>Người thuê</th><th>Phòng</th><th>Ngày vào</th><th>Tiền cọc / QR</th><th>Trạng thái</th><th class="text-end">Thao tác</th></tr></thead>
                <tbody>
                  ${bookings
                    .map(
                      (b) => `
                    <tr>
                      <td>#${b.id}</td>
                      <td><strong>${b.hoTen}</strong><br/><small class="text-muted">${b.email || ''} - ${b.soDienThoai}</small><br/><small class="text-muted">CCCD: ${b.soCCCD || 'Chưa nhập'}</small></td>
                      <td><strong>${b.maPhong}</strong><br/><small class="text-muted">${b.tieuDe}</small></td>
                      <td>${b.ngayNhan}</td>
                      <td><strong>${fmtVnd(b.tienCoc)} VNĐ</strong><br/><small class="text-muted">Duyệt = đã kiểm tra cọc</small></td>
                      <td><span class="admin-badge ${b.trangThai === 'ChoDuyet' ? 'warning' : b.trangThai === 'HoanTat' ? 'success' : 'danger'}">${b.trangThai === 'ChoDuyet' ? 'Chờ kiểm tra cọc' : b.trangThai === 'HoanTat' ? 'Đã duyệt' : 'Từ chối'}</span></td>
                      <td class="text-end">
                        ${
                          b.trangThai === 'ChoDuyet'
                            ? `<div class="table-action-group justify-content-end">
                                 <button type="button" class="btn btn-sm btn-primary" data-app-bk="${b.id}"><i class="fa-solid fa-check"></i> Đã nhận cọc - duyệt</button>
                                 <button type="button" class="btn btn-sm btn-outline-danger" data-rej-bk="${b.id}"><i class="fa-solid fa-xmark"></i> Từ chối</button>
                               </div>`
                            : '<span class="text-muted">Đã xử lý</span>'
                        }
                      </td>
                    </tr>
                  `
                    )
                    .join('')}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      `;
      main.querySelectorAll('[data-app-bk]').forEach((b) => {
        b.addEventListener('click', () => {
          const id = Number(b.dataset.appBk);
          const bk = bookings.find((x) => x.id === id);
          bookings = bookings.map((x) => (x.id === id ? { ...x, trangThai: 'HoanTat' } : x));
          if (bk) rooms = rooms.map((r) => (r.id === bk.troId ? { ...r, trangThai: 'DaChoThue' } : r));
          writeStore(KEYS.BOOKINGS, bookings);
          writeStore(KEYS.ROOMS, rooms);
          renderAdminSection();
          showToast('Đã duyệt yêu cầu & cập nhật phòng sang Đã cho thuê!');
        });
      });
      main.querySelectorAll('[data-rej-bk]').forEach((b) => {
        b.addEventListener('click', () => {
          const id = Number(b.dataset.rejBk);
          const bk = bookings.find((x) => x.id === id);
          bookings = bookings.map((x) => (x.id === id ? { ...x, trangThai: 'DaTuChoi' } : x));
          if (bk) rooms = rooms.map((r) => (r.id === bk.troId ? { ...r, trangThai: 'DangTrong' } : r));
          writeStore(KEYS.BOOKINGS, bookings);
          writeStore(KEYS.ROOMS, rooms);
          renderAdminSection();
          showToast('Đã từ chối yêu cầu thuê phòng.');
        });
      });
      return;
    }

    if (adminSection === 'invoices') {
      main.innerHTML = `
        <div class="admin-dashboard-page">
          <div class="admin-page-header">
            <div>
              <h1 class="admin-page-title">Thu tiền &amp; Hóa đơn</h1>
              <p class="admin-page-subtitle">Quản lý hóa đơn tiền phòng, điện nước hàng tháng và xác nhận thanh toán.</p>
            </div>
          </div>
          <div class="admin-card">
            <div class="table-responsive">
              <table class="table admin-table align-middle">
                <thead><tr><th>Phòng</th><th>Khách thuê</th><th>Kỳ</th><th>Điện + Nước + DV</th><th>Tổng tiền</th><th>Trạng thái</th><th class="text-end">Thao tác</th></tr></thead>
                <tbody>
                  ${invoices
                    .map((inv) => {
                      const total = calcInvoiceTotal(inv);
                      const extra = total - inv.tienPhong;
                      return `
                        <tr>
                          <td><strong>${inv.maPhong}</strong></td>
                          <td>${inv.khachThue}</td>
                          <td>Tháng ${inv.thang}/${inv.nam}</td>
                          <td>${fmtVnd(extra)} đ</td>
                          <td><strong class="text-primary">${fmtVnd(total)} đ</strong></td>
                          <td><span class="admin-badge ${inv.trangThai === 'DaThanhToan' ? 'success' : 'warning'}">${inv.trangThai === 'DaThanhToan' ? 'Đã thanh toán' : inv.trangThai === 'ChoXacNhan' ? 'Khách đã báo chuyển' : 'Chưa thanh toán'}</span></td>
                          <td class="text-end">
                            ${
                              inv.trangThai === 'DaThanhToan'
                                ? '<span class="text-muted">Hoàn tất</span>'
                                : `<button type="button" class="btn btn-sm btn-primary" data-pay-admin="${inv.id}">Xác nhận đã thu</button>`
                            }
                          </td>
                        </tr>
                      `;
                    })
                    .join('')}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      `;
      main.querySelectorAll('[data-pay-admin]').forEach((b) => {
        b.addEventListener('click', () => {
          const id = Number(b.dataset.payAdmin);
          invoices = invoices.map((i) => (i.id === id ? { ...i, trangThai: 'DaThanhToan' } : i));
          writeStore(KEYS.INVOICES, invoices);
          renderAdminSection();
          showToast('Đã xác nhận thu tiền hóa đơn!');
        });
      });
      return;
    }

    if (adminSection === 'repairs') {
      main.innerHTML = `
        <div class="admin-dashboard-page">
          <div class="admin-page-header">
            <div><h1 class="admin-page-title">Yêu cầu sửa chữa</h1><p class="admin-page-subtitle">Tiếp nhận và xử lý sự cố từ khách thuê.</p></div>
          </div>
          <div class="admin-card">
            <div class="table-responsive">
              <table class="table admin-table align-middle">
                <thead><tr><th>Phòng</th><th>Khách thuê</th><th>Nội dung</th><th>Ngày gửi</th><th>Trạng thái</th><th class="text-end">Thao tác</th></tr></thead>
                <tbody>
                  ${repairs
                    .map(
                      (rp) => `
                    <tr>
                      <td><strong>${rp.maPhong}</strong></td>
                      <td>${rp.khachThue}</td>
                      <td>${rp.tieuDe}</td>
                      <td>${rp.ngayGui}</td>
                      <td><span class="admin-badge ${rp.trangThai === 'DaXong' ? 'success' : 'warning'}">${rp.trangThai === 'DaXong' ? 'Đã xong' : 'Đang xử lý'}</span></td>
                      <td class="text-end">
                        ${rp.trangThai === 'DaXong' ? '<span class="text-muted">Hoàn tất</span>' : `<button type="button" class="btn btn-sm btn-primary" data-done-rp="${rp.id}">Hoàn tất</button>`}
                      </td>
                    </tr>
                  `
                    )
                    .join('')}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      `;
      main.querySelectorAll('[data-done-rp]').forEach((b) => {
        b.addEventListener('click', () => {
          const id = Number(b.dataset.doneRp);
          repairs = repairs.map((r) => (r.id === id ? { ...r, trangThai: 'DaXong' } : r));
          writeStore(KEYS.REPAIRS, repairs);
          renderAdminSection();
          showToast('Đã hoàn tất xử lý yêu cầu sửa chữa.');
        });
      });
    }
  };

  // =========================================================================
  // KHÁCH THUÊ PORTAL (Views/Khachthue/Dashboard.cshtml)
  // =========================================================================
  const renderTenantSection = () => {
    const main = document.getElementById('portalMainContent');
    if (!main) return;

    const myInvoices = invoices.filter((i) => i.maPhong === 'P.204');
    const unpaidInv = myInvoices.find((i) => i.trangThai !== 'DaThanhToan');
    const totalDue = myInvoices.filter((i) => i.trangThai !== 'DaThanhToan').reduce((s, i) => s + calcInvoiceTotal(i), 0);

    if (tenantSection === 'dashboard') {
      main.innerHTML = `
        <div class="khach-page">
          <div class="khach-header">
            <div>
              <h1 class="khach-title">Tổng quan của tôi</h1>
              <p class="khach-subtitle">Theo dõi phòng đang thuê, hợp đồng và hóa đơn cá nhân.</p>
            </div>
          </div>

          <div class="khach-grid">
            <div class="khach-card"><div class="khach-stat-icon"><i class="fa-solid fa-door-open"></i></div><div class="khach-stat-label">Phòng đang thuê</div><div class="khach-stat-value">P.204</div></div>
            <div class="khach-card"><div class="khach-stat-icon"><i class="fa-solid fa-money-bill-wave"></i></div><div class="khach-stat-label">Giá thuê</div><div class="khach-stat-value">${fmtVnd(1700000)} đ</div></div>
            <div class="khach-card"><div class="khach-stat-icon"><i class="fa-solid fa-file-contract"></i></div><div class="khach-stat-label">Hợp đồng</div><div class="khach-stat-value">Đang hiệu lực</div></div>
            <div class="khach-card"><div class="khach-stat-icon"><i class="fa-solid fa-file-invoice-dollar"></i></div><div class="khach-stat-label">Cần thanh toán</div><div class="khach-stat-value">${fmtVnd(totalDue)} đ</div></div>
          </div>

          ${
            unpaidInv
              ? `
            <div class="khach-card khach-payment-highlight">
              <div class="khach-payment-content">
                <div>
                  <span class="khach-payment-label">Hóa đơn cần thanh toán gần nhất</span>
                  <h2>Tháng ${unpaidInv.thang}/${unpaidInv.nam} - ${fmtVnd(calcInvoiceTotal(unpaidInv))} đ</h2>
                  <p>Phòng ${unpaidInv.maPhong}. Nội dung chuyển khoản: <strong>HD ${unpaidInv.maPhong} T${unpaidInv.thang}</strong></p>
                  <div class="khach-actions">
                    <button type="button" class="khach-btn khach-btn-primary border-0" id="btnTenantSeeInv"><i class="fa-solid fa-file-invoice-dollar"></i> Xem chi tiết hóa đơn</button>
                    ${
                      unpaidInv.trangThai !== 'ChoXacNhan'
                        ? `<button type="button" class="khach-btn border-0" id="btnTenantMarkPaid" data-id="${unpaidInv.id}"><i class="fa-solid fa-paper-plane"></i> Tôi đã thanh toán</button>`
                        : `<span class="admin-badge warning">Đã gửi xác nhận - chờ Admin duyệt</span>`
                    }
                  </div>
                </div>
                <div class="khach-payment-qr">
                  <img src="images/QR.jpg" alt="QR thanh toán" />
                  <span>Quét QR để thanh toán</span>
                </div>
              </div>
            </div>
          `
              : ''
          }

          <div class="khach-two-col">
            <div class="khach-card">
              <h2 class="khach-section-title">Thông tin thuê phòng</h2>
              <div class="khach-info-list">
                <div class="khach-info-row"><span>Khách thuê</span><strong>Phạm Gia Huy</strong></div>
                <div class="khach-info-row"><span>Phòng</span><strong>P.204 - Phòng Trọ Sạch Đẹp Giá Sinh Viên</strong></div>
                <div class="khach-info-row"><span>Ngày vào ở</span><strong>01/06/2026</strong></div>
                <div class="khach-info-row"><span>Trạng thái cọc</span><strong>Đã thu 1.700.000 đ</strong></div>
              </div>
            </div>
            <div class="khach-card">
              <h2 class="khach-section-title">Hóa đơn gần đây</h2>
              <div class="khach-info-list">
                ${myInvoices
                  .map(
                    (i) => `
                  <div class="khach-info-row">
                    <span>Tháng ${i.thang}/${i.nam}</span>
                    <strong>${fmtVnd(calcInvoiceTotal(i))} đ (${i.trangThai === 'DaThanhToan' ? 'Đã đóng' : i.trangThai === 'ChoXacNhan' ? 'Chờ duyệt' : 'Chưa đóng'})</strong>
                  </div>
                `
                  )
                  .join('')}
              </div>
            </div>
          </div>
        </div>
      `;
      document.getElementById('btnTenantSeeInv')?.addEventListener('click', () => {
        tenantSection = 'invoices';
        renderPortal();
      });
      document.getElementById('btnTenantMarkPaid')?.addEventListener('click', (e) => {
        const id = Number(e.currentTarget.dataset.id);
        invoices = invoices.map((i) => (i.id === id ? { ...i, trangThai: 'ChoXacNhan' } : i));
        writeStore(KEYS.INVOICES, invoices);
        renderTenantSection();
        showToast('Đã gửi xác nhận chuyển khoản cho Admin kiểm tra!');
      });
      return;
    }

    if (tenantSection === 'room') {
      main.innerHTML = `
        <div class="khach-page">
          <div class="khach-header"><div><h1 class="khach-title">Phòng đang thuê - P.204</h1><p class="khach-subtitle">98 Lê Hồng Phong, Phường 7, TP. Vũng Tàu</p></div></div>
          <div class="khach-card">
            <div class="row g-4 align-items-center">
              <div class="col-md-4"><img src="images/rooms/da8234f2-deb2-47c4-9c50-a1e8294c1a93.jpg" alt="P.204" class="img-fluid rounded-3" /></div>
              <div class="col-md-8">
                <div class="khach-info-list">
                  <div class="khach-info-row"><span>Mã phòng</span><strong>P.204</strong></div>
                  <div class="khach-info-row"><span>Giá thuê</span><strong>1.700.000 đ/tháng</strong></div>
                  <div class="khach-info-row"><span>Diện tích</span><strong>18 m²</strong></div>
                  <div class="khach-info-row"><span>Thời hạn hợp đồng</span><strong>01/06/2026 – 01/06/2027</strong></div>
                </div>
              </div>
            </div>
          </div>
        </div>
      `;
      return;
    }

    if (tenantSection === 'invoices') {
      main.innerHTML = `
        <div class="khach-page">
          <div class="khach-header"><div><h1 class="khach-title">Hóa đơn của tôi</h1><p class="khach-subtitle">Chi tiết tiền phòng và chỉ số điện nước từng tháng.</p></div></div>
          <div class="admin-card">
            <div class="table-responsive">
              <table class="table admin-table align-middle">
                <thead><tr><th>Kỳ</th><th>Tiền phòng</th><th>Điện</th><th>Nước</th><th>Dịch vụ</th><th>Tổng</th><th>Trạng thái</th></tr></thead>
                <tbody>
                  ${myInvoices
                    .map((i) => {
                      const d = (i.chiSoDienMoi - i.chiSoDienCu) * i.donGiaDien;
                      const n = (i.chiSoNuocMoi - i.chiSoNuocCu) * i.donGiaNuoc;
                      return `
                        <tr>
                          <td><strong>Tháng ${i.thang}/${i.nam}</strong></td>
                          <td>${fmtVnd(i.tienPhong)} đ</td>
                          <td>${i.chiSoDienMoi - i.chiSoDienCu} kWh (${fmtVnd(d)} đ)</td>
                          <td>${i.chiSoNuocMoi - i.chiSoNuocCu} m³ (${fmtVnd(n)} đ)</td>
                          <td>${fmtVnd(i.phiDichVu)} đ</td>
                          <td><strong class="text-primary">${fmtVnd(calcInvoiceTotal(i))} đ</strong></td>
                          <td><span class="admin-badge ${i.trangThai === 'DaThanhToan' ? 'success' : 'warning'}">${i.trangThai === 'DaThanhToan' ? 'Đã thanh toán' : i.trangThai === 'ChoXacNhan' ? 'Chờ xác nhận' : 'Chưa thanh toán'}</span></td>
                        </tr>
                      `;
                    })
                    .join('')}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      `;
      return;
    }

    if (tenantSection === 'repairs') {
      main.innerHTML = `
        <div class="khach-page">
          <div class="khach-header"><div><h1 class="khach-title">Yêu cầu sửa chữa</h1><p class="khach-subtitle">Báo sự cố phòng P.204 để chủ trọ xử lý.</p></div></div>
          <div class="khach-card mb-4">
            <form id="khachRepairForm" class="row g-2">
              <div class="col-md-7"><input type="text" id="krTitle" class="form-control" placeholder="Mô tả sự cố (VD: Bóng đèn nhấp nháy...)" required /></div>
              <div class="col-md-3"><select id="krLevel" class="form-select"><option>Bình thường</option><option>Khẩn cấp</option></select></div>
              <div class="col-md-2"><button type="submit" class="btn btn-primary w-100">Gửi</button></div>
            </form>
          </div>
          <div class="admin-card">
            <div class="table-responsive">
              <table class="table admin-table align-middle">
                <thead><tr><th>Nội dung</th><th>Mức độ</th><th>Ngày gửi</th><th>Trạng thái</th></tr></thead>
                <tbody>
                  ${repairs
                    .map(
                      (r) => `
                    <tr><td>${r.tieuDe}</td><td>${r.mucDo}</td><td>${r.ngayGui}</td><td><span class="admin-badge ${r.trangThai === 'DaXong' ? 'success' : 'warning'}">${r.trangThai === 'DaXong' ? 'Đã xong' : 'Đang xử lý'}</span></td></tr>
                  `
                    )
                    .join('')}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      `;
      document.getElementById('khachRepairForm')?.addEventListener('submit', (e) => {
        e.preventDefault();
        repairs = [
          {
            id: Date.now(),
            maPhong: 'P.204',
            khachThue: 'Phạm Gia Huy',
            tieuDe: document.getElementById('krTitle').value.trim(),
            mucDo: document.getElementById('krLevel').value,
            ngayGui: new Date().toLocaleDateString('vi-VN'),
            trangThai: 'DangXuLy',
          },
          ...repairs,
        ];
        writeStore(KEYS.REPAIRS, repairs);
        renderTenantSection();
        showToast('Đã gửi yêu cầu sửa chữa!');
      });
    }
  };

  // =========================================================================
  // EVENT WIRING
  // =========================================================================
  document.querySelectorAll('[data-go]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      goTo(el.dataset.go);
    });
  });

  document.getElementById('publicBackBtn')?.addEventListener('click', () => {
    goTo(prevPage && prevPage !== currentPage ? prevPage : 'home');
  });

  document.getElementById('homeSearchForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    document.getElementById('advKhuVuc').value = document.getElementById('homeKhuVuc').value;
    document.getElementById('advCategory').value = document.getElementById('homeCategory').value;
    document.getElementById('advGia').value = document.getElementById('homeGia').value;
    document.getElementById('advTuKhoa').value = document.getElementById('homeTuKhoa').value;
    goTo('search');
  });

  document.getElementById('advSearchForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    renderSearchResults();
  });

  document.getElementById('togglePwdBtn')?.addEventListener('click', (e) => {
    const inp = document.getElementById('loginPassword');
    if (inp.type === 'password') {
      inp.type = 'text';
      e.currentTarget.textContent = '🙈';
    } else {
      inp.type = 'password';
      e.currentTarget.textContent = '👁';
    }
  });

  document.getElementById('loginForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const email = document.getElementById('loginEmail').value.trim().toLowerCase();
    const isAdmin = email.includes('admin');
    currentUser = {
      email: email || 'khach@gmail.com',
      role: isAdmin ? 'Admin' : 'Khachthue',
      name: isAdmin ? 'Admin' : 'Phạm Gia Huy',
    };
    writeStore(KEYS.AUTH, currentUser);
    showToast(`Đăng nhập thành công (${currentUser.role})!`);
    goTo(isAdmin ? 'admin-portal' : 'tenant-portal');
  });

  document.getElementById('quickAdminBtn')?.addEventListener('click', () => {
    currentUser = { email: 'admin@gmail.com', role: 'Admin', name: 'Admin' };
    writeStore(KEYS.AUTH, currentUser);
    goTo('admin-portal', { section: 'overview' });
  });

  document.getElementById('quickTenantBtn')?.addEventListener('click', () => {
    currentUser = { email: 'khach@gmail.com', role: 'Khachthue', name: 'Phạm Gia Huy' };
    writeStore(KEYS.AUTH, currentUser);
    goTo('tenant-portal', { section: 'dashboard' });
  });

  document.getElementById('portalBrandLink')?.addEventListener('click', (e) => {
    e.preventDefault();
    if (currentUser?.role === 'Admin') { adminSection = 'overview'; renderPortal(); }
    else { tenantSection = 'dashboard'; renderPortal(); }
  });

  document.getElementById('portalBackHomeBtn')?.addEventListener('click', () => goTo('home'));
  document.getElementById('portalLogoutBtn')?.addEventListener('click', () => {
    currentUser = null;
    writeStore(KEYS.AUTH, null);
    goTo('home');
    showToast('Đã đăng xuất.');
  });

  document.getElementById('adminMenuToggle')?.addEventListener('click', () => {
    document.getElementById('adminSidebar')?.classList.toggle('open');
  });

  renderNavbarActions();
  renderHomeRooms();
})();
