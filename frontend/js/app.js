const API_URL = 'http://localhost:5000/api';
let currentUser = null;
let cart = [];
let favorites = [];
let selectedImages = []; // Галерея выбранных ИИ-изображений
let promoCode = null;
let pendingUserId = null;
let pickupPoints = [];

console.log('✅ app.js загружен');

// ==================== TOAST УВЕДОМЛЕНИЯ ====================
function showToast(message, type = 'info', duration = 3000) {
    let container = document.querySelector('.toast-container');
    if (!container) {
        container = document.createElement('div');
        container.className = 'toast-container';
        document.body.appendChild(container);
    }
    
    const icons = { success: '✅', error: '❌', warning: '⚠️', info: 'ℹ️' };
    
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `
        <span class="toast-icon">${icons[type] || icons.info}</span>
        <span class="toast-message">${message}</span>
        <button class="toast-close" onclick="this.parentElement.remove()">✕</button>
    `;
    
    container.appendChild(toast);
    
    setTimeout(() => {
        toast.classList.add('removing');
        setTimeout(() => toast.remove(), 300);
    }, duration);
}

// ==================== КОНСТАНТЫ ====================
const PROMOS = {
    'SALE10': { discount: 10, name: 'Скидка 10%' },
    'SALE20': { discount: 20, name: 'Скидка 20%' },
    'FREESHIP': { freeShipping: true, name: 'Бесплатная доставка' },
    'VIP': { discount: 30, name: 'VIP скидка 30%' }
};

const PRODUCT_TRANSLATIONS = {
    'греч': 'buckwheat porridge', 'гречнев': 'buckwheat', 'крупа': 'grain cereal',
    'рис': 'rice', 'макарон': 'pasta', 'спагетт': 'spaghetti', 'хлеб': 'bread loaf',
    'булк': 'bun', 'пирож': 'pie', 'печень': 'cookies', 'торт': 'cake',
    'молоко': 'milk bottle', 'сыр': 'cheese', 'масло': 'butter', 'яйц': 'eggs',
    'колбас': 'sausage', 'мясо': 'meat', 'куриц': 'chicken', 'рыб': 'fish',
    'овощ': 'vegetables', 'фрукт': 'fruits', 'яблок': 'apple', 'банан': 'banana',
    'апельсин': 'orange', 'кофе': 'coffee cup', 'чай': 'tea', 'сок': 'juice',
    'вода': 'water bottle', 'шоколад': 'chocolate bar', 'конфет': 'candy',
    'наушник': 'headphones', 'телефон': 'smartphone', 'ноутбук': 'laptop',
    'планшет': 'tablet', 'часы': 'watch', 'камер': 'camera', 'книг': 'book',
    'игрушк': 'toy', 'обув': 'shoes', 'кроссовк': 'sneakers', 'одежд': 'clothing',
    'плать': 'dress', 'футболк': 't-shirt', 'джинс': 'jeans', 'сумк': 'bag',
    'рюкзак': 'backpack', 'автомобил': 'car', 'машин': 'car vehicle',
    'велосипед': 'bicycle', 'цветы': 'flowers bouquet', 'растен': 'plant in pot',
    'свеч': 'candle', 'косметик': 'cosmetics', 'парфюм': 'perfume bottle',
    'крем': 'cream jar', 'шампун': 'shampoo bottle', 'мыло': 'soap',
    'полотенц': 'towel', 'подушк': 'pillow', 'одеял': 'blanket',
    'лампа': 'lamp', 'стул': 'chair', 'стол': 'table', 'диван': 'sofa',
    'картин': 'painting', 'зеркал': 'mirror', 'ваза': 'vase'
};

const DELETE_REASONS_PRODUCTS = [
    'Нарушение правил размещения', 'Не соответствует описанию', 'Поддельный товар',
    'Запрещённый товар', 'Спам или мошенничество', 'Низкое качество фото', 'Другая причина'
];

const DELETE_REASONS_USERS = [
    'Спам и мошенничество', 'Нарушение правил сообщества', 'Фейковый аккаунт',
    'Многократные жалобы', 'Другая причина'
];

document.addEventListener('DOMContentLoaded', async () => {
    await checkAuth();
    updateCartCount();
    showPage('home');
});

// ==================== НАВИГАЦИЯ ====================
async function showPage(pageName) {
    // 1. Скрываем все страницы
    document.querySelectorAll('.page').forEach(page => {
        page.style.display = 'none';
    });
    
    // 2. Подсветка активной вкладки в навигации
    document.querySelectorAll('.nav-link').forEach(link => {
        link.classList.remove('active');
    });
    const activeLink = document.querySelector(`.nav-link[data-page="${pageName}"]`);
    if (activeLink) {
        activeLink.classList.add('active');
    }
    
    // 3. Показываем нужную страницу
    const el = document.getElementById(`${pageName}-page`);
    if (el) el.style.display = 'block';

    // 4. Загружаем контент для каждой страницы
    if (pageName === 'home') {
        await loadHomeProducts();
    } else if (pageName === 'products') {
        await loadProducts();
    } else if (pageName === 'cart') {
        if (currentUser) await loadCartFromServer();
        await displayCart();
    } else if (pageName === 'profile') {
        await loadProfile();
    } else if (pageName === 'admin') {
        await loadAdminPanel();
    } else if (pageName === 'favorites') {
        if (currentUser) await loadFavoritesFromServer();
        await loadFavorites();
    } else if (pageName === 'add-product') {
        // Сброс галереи при открытии формы добавления товара
        selectedImages = [];
        renderSelectedImages();
    }
    
    // 5. Прокрутка вверх
    window.scrollTo(0, 0);
}

// ==================== АВТОРИЗАЦИЯ ====================
async function checkAuth() {
    const token = localStorage.getItem('token');
    const user = localStorage.getItem('user');
    if (token && user) {
        currentUser = JSON.parse(user);
        updateUIForAuth();
        await loadFavoritesFromServer();
        await loadCartFromServer();
        updateCartCount();
    }
}

function updateUIForAuth() {
    const isLogged = !!currentUser;
    const loginLink = document.getElementById('login-link');
    const profileLink = document.getElementById('profile-link');
    const logoutLink = document.getElementById('logout-link');
    const addProductBtn = document.getElementById('add-product-btn');
    const adminLink = document.getElementById('admin-link');
    // Показываем/скрываем кнопку в hero-блоке
    const heroAddBtn = document.getElementById('hero-add-btn');
    if (heroAddBtn) heroAddBtn.style.display = isLogged ? 'inline-block' : 'none';
    if (loginLink) loginLink.style.display = isLogged ? 'none' : 'inline-flex';
    if (profileLink) profileLink.style.display = isLogged ? 'inline-flex' : 'none';
    if (logoutLink) logoutLink.style.display = isLogged ? 'inline-flex' : 'none';
    if (addProductBtn) addProductBtn.style.display = isLogged ? 'inline-flex' : 'none';
    if (adminLink) adminLink.style.display = (isLogged && currentUser.role === 'admin') ? 'inline-flex' : 'none';
}

function switchAuthTab(tab) {
    document.getElementById('login-form').style.display = tab === 'login' ? 'block' : 'none';
    document.getElementById('register-form').style.display = tab === 'register' ? 'block' : 'none';
    document.getElementById('login-tab').classList.toggle('active', tab === 'login');
    document.getElementById('register-tab').classList.toggle('active', tab === 'register');
    const verifyForm = document.getElementById('verify-form');
    if (verifyForm) verifyForm.style.display = 'none';
}

async function handleLogin(e) {
    e.preventDefault();
    const email = document.getElementById('login-email').value;
    const password = document.getElementById('login-password').value;
    try {
        const res = await fetch(`${API_URL}/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password })
        });
        const data = await res.json();
        if (res.ok) {
            localStorage.setItem('token', data.token);
            localStorage.setItem('user', JSON.stringify(data.user));
            currentUser = data.user;
            updateUIForAuth();
            await loadFavoritesFromServer();
            await loadCartFromServer();
            updateCartCount();
            showPage('home');
            showToast('Добро пожаловать, ' + data.user.username + '!', 'success');
        } else {
            document.getElementById('login-error').textContent = data.message;
        }
    } catch (err) {
        document.getElementById('login-error').textContent = 'Ошибка подключения к серверу';
    }
}

async function handleRegister(e) {
    e.preventDefault();
    const username = document.getElementById('register-username').value;
    const email = document.getElementById('register-email').value;
    const phone = document.getElementById('register-phone').value;
    const password = document.getElementById('register-password').value;
    
    try {
        const res = await fetch(`${API_URL}/auth/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, email, phone, password })
        });
        const data = await res.json();
        if (res.ok) {
            pendingUserId = data.userId;
            document.getElementById('register-form').style.display = 'none';
            document.getElementById('verify-form').style.display = 'block';
            showToast('Код отправлен на ' + email, 'success');
        } else {
            document.getElementById('register-error').textContent = data.message;
        }
    } catch (err) {
        document.getElementById('register-error').textContent = 'Ошибка подключения';
    }
}

async function verifyCode() {
    const code = document.getElementById('verify-code').value.trim();
    const errorEl = document.getElementById('verify-error');
    
    if (!code || code.length !== 6) {
        errorEl.textContent = 'Введите 6-значный код';
        return;
    }
    
    try {
        const res = await fetch(`${API_URL}/auth/verify`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userId: pendingUserId, code })
        });
        const data = await res.json();
        
        if (res.ok) {
            localStorage.setItem('token', data.token);
            localStorage.setItem('user', JSON.stringify(data.user));
            currentUser = data.user;
            updateUIForAuth();
            await loadFavoritesFromServer();
            await loadCartFromServer();
            updateCartCount();
            showPage('home');
            showToast('🎉 Регистрация завершена! Добро пожаловать, ' + data.user.username, 'success');
            document.getElementById('register-form').reset();
            document.getElementById('verify-form').style.display = 'none';
            document.getElementById('register-form').style.display = 'block';
            pendingUserId = null;
        } else {
            errorEl.textContent = data.message;
        }
    } catch (err) {
        errorEl.textContent = 'Ошибка подключения';
    }
}

async function resendCode() {
    if (!pendingUserId) {
        showToast('Сначала зарегистрируйтесь', 'warning');
        return;
    }
    
    try {
        const res = await fetch(`${API_URL}/auth/resend-code`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userId: pendingUserId })
        });
        const data = await res.json();
        
        if (res.ok) {
            showToast('Код отправлен повторно', 'success');
        } else {
            showToast(data.message, 'error');
        }
    } catch (err) {
        showToast('Ошибка отправки', 'error');
    }
}

function logout() {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    currentUser = null;
    cart = [];
    favorites = [];
    selectedImages = [];
    updateUIForAuth();
    updateCartCount();
    showPage('home');
    showToast('Вы вышли из аккаунта', 'info');
}

// ==================== ГЛАВНАЯ СТРАНИЦА ====================
async function loadHomeProducts() {
    const grid = document.getElementById('home-products-grid');
    if (!grid) return;
    
    try {
        const res = await fetch(`${API_URL}/products?limit=8`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        
        const products = data.products || data;
        
        if (Array.isArray(products) && products.length > 0) {
            grid.innerHTML = products.map(p => `
                <div class="product-card" onclick="showProductDetail('${p._id}')">
                    <button class="fav-btn ${isFavorite(p._id) ? 'active' : ''}" onclick="event.stopPropagation();toggleFavorite('${p._id}')">
                        ${isFavorite(p._id) ? '❤️' : '🤍'}
                    </button>
                    <img src="${p.images && p.images[0] ? 'http://localhost:5000' + p.images[0] : 'https://via.placeholder.com/300x200?text=Нет+фото'}" alt="${p.title}">
                    <div class="product-card-content">
                        <h3>${p.title}</h3>
                        <div class="price">${Number(p.price).toLocaleString('ru-RU')} ₽</div>
                        <div class="category">${p.category}</div>
                    </div>
                </div>
            `).join('');
        } else {
            grid.innerHTML = '<p class="loading">Пока нет товаров. Добавьте первый!</p>';
        }
    } catch (err) {
        console.error('❌ Ошибка загрузки товаров:', err);
        grid.innerHTML = `<p class="loading">⚠️ Ошибка загрузки: ${err.message}</p>`;
    }
}

function filterByCategory(category) {
    showPage('products');
    setTimeout(() => {
        const categoryFilter = document.getElementById('category-filter');
        if (categoryFilter) {
            categoryFilter.value = category;
            loadProducts();
        }
    }, 100);
}

// ==================== ТОВАРЫ ====================
async function loadProducts() {
    const search = document.getElementById('search-input')?.value || '';
    const category = document.getElementById('category-filter')?.value || '';
    let url = `${API_URL}/products?`;
    if (search) url += `search=${encodeURIComponent(search)}&`;
    if (category) url += `category=${encodeURIComponent(category)}&`;
    try {
        const res = await fetch(url);
        const data = await res.json();
        displayProducts(data.products);
    } catch (err) {
        console.error(err);
    }
}

function displayProducts(products) {
    const grid = document.getElementById('products-grid');
    if (!grid) return;
    if (!products || products.length === 0) {
        grid.innerHTML = '<p class="loading">Товаров пока нет. Добавьте первый!</p>';
        return;
    }
    grid.innerHTML = products.map(p => `
        <div class="product-card" onclick="showProductDetail('${p._id}')">
            <button class="fav-btn ${isFavorite(p._id) ? 'active' : ''}" onclick="event.stopPropagation();toggleFavorite('${p._id}')">
                ${isFavorite(p._id) ? '❤️' : '🤍'}
            </button>
            <img src="${p.images && p.images[0] ? 'http://localhost:5000' + p.images[0] : 'https://via.placeholder.com/300x200?text=Нет+фото'}" alt="${p.title}">
            <div class="product-card-content">
                <h3>${p.title}</h3>
                <div class="price">${Number(p.price).toLocaleString('ru-RU')} ₽</div>
                <div class="category">${p.category}</div>
            </div>
        </div>
    `).join('');
}

async function showProductDetail(productId) {
    try {
        const res = await fetch(`${API_URL}/products/${productId}`);
        
        if (!res.ok) {
            showToast('Товар не найден или был удалён', 'error');
            showPage('products');
            return;
        }
        
        const p = await res.json();
        const imgSrc = p.images && p.images[0] ? 'http://localhost:5000' + p.images[0] : 'https://via.placeholder.com/500?text=Нет+фото';
        const isOwner = currentUser && (String(currentUser.id) === String(p.seller?._id) || currentUser.role === 'admin');
        
        document.getElementById('product-detail-content').innerHTML = `
            <div style="background:white;padding:2rem;border-radius:10px;">
                <button onclick="showPage('products')" class="btn btn-secondary">← Назад</button>
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:2rem;margin-top:2rem;">
                    <div><img src="${imgSrc}" style="width:100%;border-radius:10px;"></div>
                    <div>
                        <h1>${p.title}</h1>
                        <p style="color:#666;margin:1rem 0;">Категория: ${p.category}</p>
                        <div style="font-size:2rem;color:#667eea;font-weight:bold;margin:1rem 0;">${Number(p.price).toLocaleString('ru-RU')} ₽</div>
                        <p style="margin:1rem 0;">${p.description}</p>
                        <p>В наличии: ${p.stock} шт.</p>
                        <p>Продавец: ${p.seller?.username}</p>
                        <button onclick="addToCart('${p._id}')" class="btn btn-primary" style="margin-top:1rem;">🛒 В корзину</button>
                        ${isOwner ? `<button onclick="deleteProduct('${p._id}')" class="btn btn-danger" style="margin-top:1rem;margin-left:1rem;">Удалить</button>` : ''}
                    </div>
                </div>
                
                <div style="margin-top:3rem;padding-top:2rem;border-top:2px solid #e2e8f0;">
                    <h3 style="margin-bottom:1rem;">💬 Отзывы</h3>
                    <div id="reviews-container">
                        <p class="loading">Загрузка отзывов...</p>
                    </div>
                    
                    ${currentUser ? `
                        <div style="margin-top:2rem;padding:1.5rem;background:#f8fafc;border-radius:10px;">
                            <h4 style="margin-bottom:1rem;">Оставить отзыв</h4>
                            <div class="form-group">
                                <label>Ваша оценка:</label>
                                <div id="rating-stars" style="font-size:2rem;cursor:pointer;">
                                    <span onclick="setRating(1)" class="star" data-rating="1">☆</span>
                                    <span onclick="setRating(2)" class="star" data-rating="2">☆</span>
                                    <span onclick="setRating(3)" class="star" data-rating="3">☆</span>
                                    <span onclick="setRating(4)" class="star" data-rating="4">☆</span>
                                    <span onclick="setRating(5)" class="star" data-rating="5">☆</span>
                                </div>
                                <input type="hidden" id="review-rating" value="0">
                            </div>
                            <div class="form-group">
                                <label>Комментарий:</label>
                                <textarea id="review-text" rows="4" placeholder="Поделитесь впечатлениями о товаре..." style="width:100%;padding:0.75rem;border:2px solid #e2e8f0;border-radius:8px;font-size:1rem;resize:vertical;"></textarea>
                            </div>
                            <button onclick="submitReview('${p._id}')" class="btn btn-primary">Отправить отзыв</button>
                            <div id="review-error" class="error-message"></div>
                        </div>
                    ` : '<p style="color:#718096;">Войдите, чтобы оставить отзыв</p>'}
                </div>
            </div>
        `;
        
        showPage('product-detail');
        loadReviews(productId);
    } catch (err) {
        showToast('Ошибка загрузки товара', 'error');
        showPage('products');
    }
}

// ==================== ОТЗЫВЫ ====================
let selectedRating = 0;

function setRating(rating) {
    selectedRating = rating;
    document.getElementById('review-rating').value = rating;
    const stars = document.querySelectorAll('.star');
    stars.forEach((star, idx) => {
        star.textContent = idx < rating ? '★' : '☆';
        star.style.color = idx < rating ? '#ffc107' : '#ccc';
    });
}

async function loadReviews(productId) {
    const container = document.getElementById('reviews-container');
    if (!container) return;
    
    try {
        const res = await fetch(`${API_URL}/reviews/${productId}`);
        const data = await res.json();
        
        if (data.total === 0) {
            container.innerHTML = '<p style="color:#718096;">Пока нет отзывов. Будьте первым!</p>';
            return;
        }
        
        let html = `
            <div style="margin-bottom:1.5rem;padding:1rem;background:#f0f4ff;border-radius:8px;">
                <span style="font-size:1.5rem;color:#ffc107;">★</span>
                <span style="font-size:1.5rem;font-weight:bold;color:#2d3748;">${data.avgRating}</span>
                <span style="color:#718096;">из 5 (${data.total} отзывов)</span>
            </div>
        `;
        
        html += data.reviews.map(r => {
            const currentUserId = currentUser?.id || currentUser?._id;
            const authorId = r.author?._id || r.author?.id;
            const isAuthor = currentUserId && authorId && String(currentUserId) === String(authorId);
            const isAdmin = currentUser?.role === 'admin';
            const canDelete = isAuthor || isAdmin;
            
            const authorName = r.author?.username || 'Пользователь';
            const stars = '★'.repeat(r.rating) + '☆'.repeat(5 - r.rating);
            const date = new Date(r.createdAt).toLocaleDateString('ru-RU');
            
            return `
                <div style="padding:1rem;background:#f8fafc;border-radius:8px;margin-bottom:1rem;border-left:4px solid #667eea;">
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.5rem;">
                        <div>
                            <strong style="color:#2d3748;">${authorName}</strong>
                            <span style="color:#ffc107;margin-left:10px;">${stars}</span>
                        </div>
                        <span style="color:#a0aec0;font-size:0.85rem;">${date}</span>
                    </div>
                    <p style="color:#4a5568;margin:0;">${r.text}</p>
                    ${canDelete ? 
                        `<button onclick="deleteReview('${r._id}', '${productId}')" 
                            style="margin-top:0.5rem;padding:0.3rem 0.8rem;background:#dc3545;color:white;border:none;border-radius:15px;cursor:pointer;font-size:0.8rem;">
                            🗑 Удалить
                        </button>` : ''}
                </div>
            `;
        }).join('');
        
        container.innerHTML = html;
    } catch (err) {
        container.innerHTML = '<p class="error-message">Ошибка загрузки отзывов</p>';
    }
}

async function submitReview(productId) {
    const rating = document.getElementById('review-rating').value;
    const text = document.getElementById('review-text').value.trim();
    const errorEl = document.getElementById('review-error');
    
    if (!rating || rating === '0') {
        errorEl.textContent = 'Выберите оценку';
        return;
    }
    
    if (!text) {
        errorEl.textContent = 'Напишите комментарий';
        return;
    }
    
    try {
        const res = await fetch(`${API_URL}/reviews`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${localStorage.getItem('token')}`
            },
            body: JSON.stringify({ productId, rating: Number(rating), text })
        });
        
        const data = await res.json();
        
        if (res.ok) {
            errorEl.textContent = '';
            document.getElementById('review-text').value = '';
            setRating(0);
            showToast('Отзыв добавлен!', 'success');
            loadReviews(productId);
        } else {
            errorEl.textContent = data.message;
        }
    } catch (err) {
        errorEl.textContent = 'Ошибка подключения';
    }
}

async function deleteReview(reviewId, productId) {
    if (!confirm('Удалить отзыв?')) return;
    
    try {
        const res = await fetch(`${API_URL}/reviews/${reviewId}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
        });
        
        if (res.ok) {
            showToast('Отзыв удалён', 'success');
            loadReviews(productId);
        } else {
            const data = await res.json();
            showToast(data.message, 'error');
        }
    } catch (err) {
        showToast('Ошибка удаления', 'error');
    }
}

// ==================== ИЗБРАННОЕ ====================
async function loadFavoritesFromServer() {
    if (!currentUser) {
        favorites = JSON.parse(localStorage.getItem('favorites')) || [];
        return;
    }
    
    try {
        const res = await fetch(`${API_URL}/favorites`, {
            headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
        });
        if (res.ok) {
            favorites = await res.json();
        } else {
            favorites = [];
        }
    } catch (err) {
        console.error('❌ Ошибка загрузки избранного:', err);
        favorites = [];
    }
}

async function toggleFavorite(productId) {
    if (!currentUser) {
        const idx = favorites.indexOf(productId);
        if (idx > -1) {
            favorites.splice(idx, 1);
            showToast('Удалено из избранного', 'info');
        } else {
            favorites.push(productId);
            showToast('Добавлено в избранное ❤️', 'success');
        }
        localStorage.setItem('favorites', JSON.stringify(favorites));
        updateCartCount();
        if (document.getElementById('cart-page').style.display !== 'none') displayCart();
        if (document.getElementById('favorites-page').style.display !== 'none') loadFavorites();
        if (document.getElementById('products-page').style.display !== 'none') loadProducts();
        if (document.getElementById('home-page').style.display !== 'none') loadHomeProducts();
        return;
    }
    
    try {
        const res = await fetch(`${API_URL}/favorites`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${localStorage.getItem('token')}`
            },
            body: JSON.stringify({ productId })
        });
        
        const data = await res.json();
        
        if (res.ok) {
            await loadFavoritesFromServer();
            updateCartCount();
            
            if (data.isFavorite) {
                showToast('Добавлено в избранное ❤️', 'success');
            } else {
                showToast('Удалено из избранного', 'info');
            }
            
            if (document.getElementById('cart-page').style.display !== 'none') displayCart();
            if (document.getElementById('favorites-page').style.display !== 'none') loadFavorites();
            if (document.getElementById('products-page').style.display !== 'none') loadProducts();
            if (document.getElementById('home-page').style.display !== 'none') loadHomeProducts();
        } else {
            showToast(data.message, 'error');
        }
    } catch (err) {
        showToast('Ошибка подключения', 'error');
    }
}

async function loadFavorites() {
    const grid = document.getElementById('favorites-grid');
    const empty = document.getElementById('favorites-empty');
    
    if (!grid || !empty) return;
    
    if (favorites.length === 0 && currentUser) {
        grid.innerHTML = '<p class="loading" style="grid-column:1/-1;text-align:center;padding:3rem;">⏳ Загрузка избранного...</p>';
        empty.style.display = 'none';
        await loadFavoritesFromServer();
    }
    
    if (favorites.length === 0) {
        grid.innerHTML = '';
        empty.style.display = 'block';
        return;
    }
    
    empty.style.display = 'none';
    
    let products = currentUser ? favorites : [];
    
    if (!currentUser) {
        products = await Promise.all(favorites.map(async id => {
            const res = await fetch(`${API_URL}/products/${id}`);
            if (!res.ok) return null;
            return res.json();
        }));
        products = products.filter(p => p);
    }
    
    grid.innerHTML = products.map(p => `
        <div class="product-card" onclick="showProductDetail('${p._id}')">
            <button class="fav-btn active" onclick="event.stopPropagation();toggleFavorite('${p._id}')">❤️</button>
            <img src="${p.images && p.images[0] ? 'http://localhost:5000' + p.images[0] : 'https://via.placeholder.com/300x200'}" alt="${p.title}">
            <div class="product-card-content">
                <h3>${p.title}</h3>
                <div class="price">${Number(p.price).toLocaleString('ru-RU')} ₽</div>
                <div class="category">${p.category}</div>
                <button onclick="event.stopPropagation();addToCart('${p._id}')" class="btn btn-primary btn-small" style="margin-top:10px;width:100%;">🛒 В корзину</button>
            </div>
        </div>
    `).join('');
}

function isFavorite(productId) {
    if (currentUser) {
        return favorites.some(p => p._id === productId);
    }
    return favorites.includes(productId);
}

// ==================== КОРЗИНА ====================
async function loadCartFromServer() {
    if (!currentUser) {
        cart = JSON.parse(localStorage.getItem('cart')) || [];
        return;
    }
    
    try {
        const res = await fetch(`${API_URL}/cart`, {
            headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
        });
        if (res.ok) {
            const items = await res.json();
            cart = items.map(i => ({
                productId: i.product._id,
                quantity: i.quantity,
                product: i.product
            }));
        } else {
            cart = [];
        }
    } catch (err) {
        console.error('❌ Ошибка загрузки корзины:', err);
        cart = [];
    }
}

async function addToCart(productId) {
    if (!currentUser) {
        const existing = cart.find(i => i.productId === productId);
        if (existing) existing.quantity += 1;
        else cart.push({ productId, quantity: 1 });
        localStorage.setItem('cart', JSON.stringify(cart));
        updateCartCount();
        showToast('Товар добавлен в корзину!', 'success');
        return;
    }
    
    try {
        const res = await fetch(`${API_URL}/cart`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${localStorage.getItem('token')}`
            },
            body: JSON.stringify({ productId, quantity: 1 })
        });
        
        const data = await res.json();
        
        if (res.ok) {
            await loadCartFromServer();
            updateCartCount();
            showToast('Товар добавлен в корзину!', 'success');
            if (document.getElementById('cart-page').style.display !== 'none') displayCart();
        } else {
            showToast(data.message, 'error');
        }
    } catch (err) {
        showToast('Ошибка подключения', 'error');
    }
}

function updateCartCount() {
    const el = document.getElementById('cart-count');
    if (el) el.textContent = cart.reduce((s, i) => s + i.quantity, 0);
    const favEl = document.getElementById('favorites-count');
    if (favEl) favEl.textContent = favorites.length;
}

async function displayCart() {
    const items = document.getElementById('cart-items');
    const empty = document.getElementById('cart-empty');
    const sidebar = document.getElementById('cart-sidebar');
    
    if (!items || !empty || !sidebar) return;
    
    if (cart.length === 0) {
    items.innerHTML = '';
    empty.style.display = 'block';
    sidebar.style.display = 'none';
    
    // Центрируем пустую корзину на всю ширину
    const container = document.querySelector('.cart-page-container');
    if (container) {
        container.style.gridTemplateColumns = '1fr';
        container.style.maxWidth = '700px';
    }
    return;
}
    
    empty.style.display = 'none';
    sidebar.style.display = 'block';

    empty.style.display = 'none';
sidebar.style.display = 'block';

// Возвращаем двухколоночный layout
const container = document.querySelector('.cart-page-container');
if (container) {
    container.style.gridTemplateColumns = '1fr 350px';
    container.style.maxWidth = '1200px';
}
    
    let list = cart;
    
    if (!currentUser) {
        list = await Promise.all(cart.map(async item => {
            const res = await fetch(`${API_URL}/products/${item.productId}`);
            if (!res.ok) return null;
            const p = await res.json();
            return { ...item, product: p };
        }));
        list = list.filter(i => i && i.product);
    }
    
    items.innerHTML = list.map(item => {
        const imgSrc = item.product.images && item.product.images[0] 
            ? 'http://localhost:5000' + item.product.images[0] 
            : 'https://via.placeholder.com/90?text=Нет+фото';
        const isFav = isFavorite(item.productId);
        
        return `
            <div class="cart-item">
                <img src="${imgSrc}" onclick="showProductDetail('${item.productId}')" style="cursor:pointer;">
                <div class="cart-item-info">
                    <h4>${item.product.title}</h4>
                    <div class="category">${item.product.category}</div>
                    <div class="cart-item-price">${Number(item.product.price).toLocaleString('ru-RU')} ₽</div>
                </div>
                <div class="cart-item-controls">
                    <div class="qty-control">
                        <button class="qty-btn" onclick="changeQty('${item.productId}', -1)">−</button>
                        <span class="qty-value">${item.quantity}</span>
                        <button class="qty-btn" onclick="changeQty('${item.productId}', 1)">+</button>
                    </div>
                    <div class="cart-item-actions">
                        <button class="icon-btn heart" onclick="toggleFavorite('${item.productId}')" title="В избранное">
                            ${isFav ? '❤️' : '🤍'}
                        </button>
                        <button class="icon-btn" onclick="removeItem('${item.productId}')" title="Удалить">🗑</button>
                    </div>
                </div>
            </div>
        `;
    }).join('');
    
    updateSummary(list);
}

function updateSummary(list) {
    if (!list || list.length === 0) {
        const sc = document.getElementById('summary-count');
        if (sc) sc.textContent = '0';
        const ss = document.getElementById('summary-subtotal');
        if (ss) ss.textContent = '0 ₽';
        const ct = document.getElementById('cart-total');
        if (ct) ct.textContent = '0 ₽';
        return;
    }
    
    const subtotal = list.reduce((s, i) => s + i.product.price * i.quantity, 0);
    const count = list.reduce((s, i) => s + i.quantity, 0);
    
    let discount = 0;
    let freeShipping = false;
    
    if (promoCode && PROMOS[promoCode]) {
        if (PROMOS[promoCode].discount) discount = subtotal * PROMOS[promoCode].discount / 100;
        if (PROMOS[promoCode].freeShipping) freeShipping = true;
    }
    
    const autoFreeDelivery = subtotal >= 5000;
    const deliveryCost = (freeShipping || autoFreeDelivery) ? 0 : 300;
    const total = Math.max(0, subtotal - discount + deliveryCost);
    
    const sc = document.getElementById('summary-count');
    if (sc) sc.textContent = count;
    const ss = document.getElementById('summary-subtotal');
    if (ss) ss.textContent = subtotal.toLocaleString('ru-RU') + ' ₽';
    
    const deliveryText = deliveryCost === 0 
        ? (autoFreeDelivery ? 'Бесплатно (заказ от 5000 ₽)' : 'Бесплатно (промокод)')
        : deliveryCost + ' ₽';
    const sd = document.getElementById('summary-delivery');
    if (sd) sd.textContent = deliveryText;
    const ct = document.getElementById('cart-total');
    if (ct) ct.textContent = total.toLocaleString('ru-RU') + ' ₽';
    
    const discountRow = document.getElementById('discount-row');
    if (discount > 0) {
        if (discountRow) discountRow.style.display = 'flex';
        const sd2 = document.getElementById('summary-discount');
        if (sd2) sd2.textContent = '-' + discount.toLocaleString('ru-RU') + ' ₽';
    } else if (discountRow) {
        discountRow.style.display = 'none';
    }
    
    window.cartSummary = { subtotal, discount, deliveryCost, total, count, autoFreeDelivery };
}

async function changeQty(id, delta) {
    if (!currentUser) {
        const item = cart.find(i => i.productId === id);
        if (item) {
            item.quantity += delta;
            if (item.quantity <= 0) cart = cart.filter(i => i.productId !== id);
            localStorage.setItem('cart', JSON.stringify(cart));
            updateCartCount();
            displayCart();
        }
        return;
    }
    
    const item = cart.find(i => i.productId === id);
    if (!item) return;
    
    const newQty = item.quantity + delta;
    
    if (newQty <= 0) {
        await removeItem(id);
        return;
    }
    
    try {
        const res = await fetch(`${API_URL}/cart/${id}`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${localStorage.getItem('token')}`
            },
            body: JSON.stringify({ quantity: newQty })
        });
        
        if (res.ok) {
            await loadCartFromServer();
            updateCartCount();
            displayCart();
        } else {
            const data = await res.json();
            showToast(data.message, 'error');
        }
    } catch (err) {
        showToast('Ошибка подключения', 'error');
    }
}

async function removeItem(id) {
    if (!currentUser) {
        cart = cart.filter(i => i.productId !== id);
        localStorage.setItem('cart', JSON.stringify(cart));
        updateCartCount();
        displayCart();
        showToast('Товар удалён из корзины', 'info');
        return;
    }
    
    try {
        const res = await fetch(`${API_URL}/cart/${id}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
        });
        
        if (res.ok) {
            await loadCartFromServer();
            updateCartCount();
            displayCart();
            showToast('Товар удалён из корзины', 'info');
        } else {
            const data = await res.json();
            showToast(data.message, 'error');
        }
    } catch (err) {
        showToast('Ошибка подключения', 'error');
    }
}

async function clearCart() {
    if (!confirm('Очистить всю корзину?')) return;
    
    if (!currentUser) {
        cart = [];
        localStorage.setItem('cart', JSON.stringify(cart));
        updateCartCount();
        displayCart();
        showToast('Корзина очищена', 'info');
        return;
    }
    
    try {
        const res = await fetch(`${API_URL}/cart`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
        });
        
        if (res.ok) {
            cart = [];
            updateCartCount();
            displayCart();
            showToast('Корзина очищена', 'info');
        } else {
            const data = await res.json();
            showToast(data.message, 'error');
        }
    } catch (err) {
        showToast('Ошибка подключения', 'error');
    }
}

// ==================== ПРОМОКОД ====================
function applyPromoCode() {
    const code = document.getElementById('promo-input').value.trim().toUpperCase();
    const msg = document.getElementById('promo-message');
    
    if (!code) {
        msg.innerHTML = '<span style="color:#dc3545;">Введите код</span>';
        return;
    }
    
    if (PROMOS[code]) {
        promoCode = code;
        msg.innerHTML = `<span style="color:#28a745;">✅ ${PROMOS[code].name} применён</span>`;
        showToast(`Промокод применён: ${PROMOS[code].name}`, 'success');
        displayCart();
    } else {
        promoCode = null;
        msg.innerHTML = '<span style="color:#dc3545;">❌ Неверный промокод</span>';
        displayCart();
    }
}

// ==================== ОФОРМЛЕНИЕ ЗАКАЗА ====================
async function openCheckout() {
    if (!currentUser) { showToast('Войдите в аккаунт', 'warning'); showPage('login'); return; }
    if (cart.length === 0) { showToast('Корзина пуста', 'warning'); return; }
    
    document.getElementById('checkout-name').value = currentUser.username || '';
    document.getElementById('checkout-phone').value = currentUser.phone || '';
    
    const s = window.cartSummary || { subtotal: 0, discount: 0, deliveryCost: 0, total: 0 };
    document.getElementById('checkout-subtotal').textContent = s.subtotal.toLocaleString('ru-RU') + ' ₽';
    document.getElementById('checkout-delivery-cost').textContent = 
        s.deliveryCost === 0 ? 'Бесплатно' : s.deliveryCost.toLocaleString('ru-RU') + ' ₽';
    document.getElementById('checkout-discount').textContent = '-' + s.discount.toLocaleString('ru-RU') + ' ₽';
    document.getElementById('checkout-total').textContent = s.total.toLocaleString('ru-RU') + ' ₽';
    
    try {
        const res = await fetch(`${API_URL}/pickup-points`);
        if (res.ok) {
            pickupPoints = await res.json();
        } else {
            pickupPoints = [];
        }
    } catch (err) {
        pickupPoints = [];
    }
    
    const pickupSelect = document.getElementById('checkout-pickup-point');
    pickupSelect.innerHTML = '<option value="">-- Выберите ПВЗ --</option>';
    pickupPoints.forEach(p => {
        pickupSelect.innerHTML += `<option value="${p._id}">${p.city}, ${p.name} — ${p.address}</option>`;
    });
    
    document.getElementById('checkout-delivery').value = 'courier';
    toggleDeliveryOptions();
    
    document.getElementById('checkout-modal').style.display = 'flex';
}

function toggleDeliveryOptions() {
    const delivery = document.getElementById('checkout-delivery').value;
    const pickupBlock = document.getElementById('pickup-select-block');
    const addressBlock = document.getElementById('address-block');
    const deliveryCostEl = document.getElementById('checkout-delivery-cost');
    const totalEl = document.getElementById('checkout-total');
    
    const s = window.cartSummary || { subtotal: 0, discount: 0, deliveryCost: 300, total: 0 };
    
    if (delivery === 'pickup') {
        pickupBlock.style.display = 'block';
        addressBlock.style.display = 'none';
        deliveryCostEl.textContent = 'Бесплатно';
        const newTotal = Math.max(0, s.subtotal - s.discount);
        totalEl.textContent = newTotal.toLocaleString('ru-RU') + ' ₽';
    } else if (delivery === 'courier') {
        pickupBlock.style.display = 'none';
        addressBlock.style.display = 'block';
        const cost = s.autoFreeDelivery ? 0 : 300;
        deliveryCostEl.textContent = cost === 0 ? 'Бесплатно' : cost + ' ₽';
        const newTotal = Math.max(0, s.subtotal - s.discount + cost);
        totalEl.textContent = newTotal.toLocaleString('ru-RU') + ' ₽';
    } else {
        pickupBlock.style.display = 'none';
        addressBlock.style.display = 'block';
        deliveryCostEl.textContent = '500 ₽';
        const newTotal = Math.max(0, s.subtotal - s.discount + 500);
        totalEl.textContent = newTotal.toLocaleString('ru-RU') + ' ₽';
    }
}

async function confirmCheckout() {
    const name = document.getElementById('checkout-name').value.trim();
    const phone = document.getElementById('checkout-phone').value.trim();
    const delivery = document.getElementById('checkout-delivery').value;
    const payment = document.getElementById('checkout-payment').value;
    
    if (!name || !phone) {
        showToast('Заполните ФИО и телефон', 'warning');
        return;
    }
    
    let address = '';
    let pickupPointId = null;
    
    if (delivery === 'pickup') {
        pickupPointId = document.getElementById('checkout-pickup-point').value;
        if (!pickupPointId) {
            showToast('Выберите пункт выдачи', 'warning');
            return;
        }
        const point = pickupPoints.find(p => p._id === pickupPointId);
        address = `${point.city}, ${point.name}, ${point.address}`;
    } else {
        address = document.getElementById('checkout-address').value.trim();
        if (!address) {
            showToast('Введите адрес доставки', 'warning');
            return;
        }
    }
    
    const items = cart.map(i => ({ product: i.productId, quantity: i.quantity }));
    
    try {
        const res = await fetch(`${API_URL}/orders`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${localStorage.getItem('token')}`
            },
            body: JSON.stringify({
                items,
                shippingAddress: {
                    street: address,
                    city: '—',
                    state: '—',
                    zipCode: '—',
                    country: 'Россия',
                    name, phone, delivery, payment, promo: promoCode,
                    pickupPointId
                }
            })
        });
        
        const data = await res.json();
        closeCheckout();
        
        if (res.ok) {
            await fetch(`${API_URL}/cart`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
            });
            
            cart = [];
            promoCode = null;
            updateCartCount();
            showToast(`🎉 Заказ #${data.order._id.slice(-6)} оформлен!`, 'success', 5000);
            showPage('profile');
        } else {
            showToast('Ошибка: ' + data.message, 'error');
        }
    } catch (err) {
        showToast('Ошибка подключения', 'error');
    }
}

function closeCheckout() {
    document.getElementById('checkout-modal').style.display = 'none';
}

// ==================== ПРОФИЛЬ ====================
async function loadProfile() {
    if (!currentUser) { showPage('login'); return; }
    
    try {
        const res = await fetch(`${API_URL}/auth/me`, {
            headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
        });
        if (res.ok) {
            const fullUser = await res.json();
            currentUser = fullUser;
            localStorage.setItem('user', JSON.stringify(fullUser));
        }
    } catch (err) {
        console.error('Ошибка загрузки профиля:', err);
    }
    
    document.getElementById('profile-name').textContent = currentUser.username;
    document.getElementById('profile-email').textContent = currentUser.email;
    document.getElementById('profile-avatar-letter').textContent = currentUser.username.charAt(0).toUpperCase();
    
    const roleBadge = document.getElementById('profile-role-badge');
    if (currentUser.role === 'admin') {
        roleBadge.textContent = '👑 Администратор';
        roleBadge.className = 'badge badge-admin';
    } else {
        roleBadge.textContent = '👤 Пользователь';
        roleBadge.className = 'badge badge-user';
    }
    
    const dateStr = new Date(currentUser.createdAt).toLocaleDateString('ru-RU');
    document.getElementById('profile-date').textContent = `📅 Регистрация: ${dateStr}`;
    
    await loadProfileStats();
    showProfileTab('orders');
}

async function loadProfileStats() {
    const headers = { 'Authorization': `Bearer ${localStorage.getItem('token')}` };
    
    try {
        const ordersRes = await fetch(`${API_URL}/orders/my-orders`, { headers });
        const orders = await ordersRes.json();
        document.getElementById('stat-orders').textContent = Array.isArray(orders) ? orders.length : 0;
    } catch (err) {
        document.getElementById('stat-orders').textContent = '0';
    }
    
    try {
        const productsRes = await fetch(`${API_URL}/products/seller/my-products`, { headers });
        const products = await productsRes.json();
        document.getElementById('stat-products').textContent = Array.isArray(products) ? products.length : 0;
    } catch (err) {
        document.getElementById('stat-products').textContent = '0';
    }
    
    document.getElementById('stat-favorites').textContent = favorites.length || 0;
    document.getElementById('stat-cart').textContent = cart.reduce((s, i) => s + i.quantity, 0) || 0;
}

async function showProfileTab(tab) {
    const content = document.getElementById('profile-content');
    
    document.querySelectorAll('.profile-tabs .tab-btn').forEach(btn => btn.classList.remove('active'));
    const tabBtn = document.getElementById(`tab-${tab}`);
    if (tabBtn) tabBtn.classList.add('active');
    
    content.innerHTML = '<p class="loading">Загрузка...</p>';
    const headers = { 'Authorization': `Bearer ${localStorage.getItem('token')}` };
    
    if (tab === 'orders') {
        try {
            const res = await fetch(`${API_URL}/orders/my-orders`, { headers });
            const orders = await res.json();
            
            if (!Array.isArray(orders) || orders.length === 0) {
                content.innerHTML = '<div class="order-card"><p style="text-align:center;color:#718096;">📦 Заказов пока нет</p></div>';
                return;
            }
            
            content.innerHTML = orders.map(o => {
                const statusClass = o.status === 'completed' ? 'status-completed' : 
                                   o.status === 'cancelled' ? 'status-cancelled' : 'status-pending';
                const statusText = o.status === 'completed' ? '✅ Выполнен' : 
                                  o.status === 'cancelled' ? '❌ Отменён' : '⏳ В обработке';
                
                return `
                    <div class="order-card">
                        <div class="order-header">
                            <div>
                                <strong>Заказ #${o._id.slice(-6)}</strong>
                                <span style="color:#718096;margin-left:10px;">${new Date(o.createdAt).toLocaleDateString('ru-RU')}</span>
                            </div>
                            <span class="order-status ${statusClass}">${statusText}</span>
                        </div>
                        <div class="order-items">
                            ${(o.items || []).map(item => `
                                <div class="order-item-row">
                                    <span>${item.product?.title || 'Товар'} × ${item.quantity}</span>
                                    <span>${((item.product?.price || item.price || 0) * item.quantity).toLocaleString('ru-RU')} ₽</span>
                                </div>
                            `).join('')}
                        </div>
                        <div class="order-total">
                            <span>Итого:</span>
                            <span>${(o.totalAmount || 0).toLocaleString('ru-RU')} ₽</span>
                        </div>
                    </div>
                `;
            }).join('');
        } catch (err) {
            content.innerHTML = '<p class="error-message">Ошибка загрузки заказов</p>';
        }
    } else if (tab === 'my-products') {
        try {
            const res = await fetch(`${API_URL}/products/seller/my-products`, { headers });
            const products = await res.json();
            
            if (!Array.isArray(products) || products.length === 0) {
                content.innerHTML = '<div class="order-card"><p style="text-align:center;color:#718096;">🛍️ У вас нет товаров</p></div>';
                return;
            }
            
            content.innerHTML = products.map(p => `
                <div class="order-card">
                    <div style="display:flex;gap:1rem;align-items:center;">
                        <img src="${p.images && p.images[0] ? 'http://localhost:5000' + p.images[0] : 'https://via.placeholder.com/80'}" 
                             style="width:80px;height:80px;object-fit:cover;border-radius:8px;">
                        <div style="flex:1;">
                            <h4 style="margin:0 0 5px 0;">${p.title}</h4>
                            <p style="margin:0;color:#718096;font-size:0.9rem;">${p.category} • В наличии: ${p.stock} шт.</p>
                            <p style="margin:5px 0 0 0;color:#667eea;font-weight:bold;font-size:1.1rem;">${Number(p.price).toLocaleString('ru-RU')} ₽</p>
                        </div>
                        <button onclick="deleteProduct('${p._id}')" class="btn btn-danger btn-small">🗑 Удалить</button>
                    </div>
                </div>
            `).join('');
        } catch (err) {
            content.innerHTML = '<p class="error-message">Ошибка загрузки товаров</p>';
        }
    } else if (tab === 'favorites') {
        await loadFavoritesFromServer();
        
        if (favorites.length === 0) {
            content.innerHTML = '<div class="order-card"><p style="text-align:center;color:#718096;">❤️ В избранном пусто</p></div>';
            return;
        }
        
        const products = currentUser ? favorites : [];
        
        content.innerHTML = products.map(p => `
            <div class="order-card">
                <div style="display:flex;gap:1rem;align-items:center;">
                    <img src="${p.images && p.images[0] ? 'http://localhost:5000' + p.images[0] : 'https://via.placeholder.com/80'}" 
                         style="width:80px;height:80px;object-fit:cover;border-radius:8px;">
                    <div style="flex:1;">
                        <h4 style="margin:0 0 5px 0;">${p.title}</h4>
                        <p style="margin:0;color:#718096;font-size:0.9rem;">${p.category}</p>
                        <p style="margin:5px 0 0 0;color:#667eea;font-weight:bold;font-size:1.1rem;">${Number(p.price).toLocaleString('ru-RU')} ₽</p>
                    </div>
                    <button onclick="toggleFavorite('${p._id}')" class="btn btn-danger btn-small">❤️ Убрать</button>
                </div>
            </div>
        `).join('');
    } else if (tab === 'settings') {
        content.innerHTML = `
            <div class="settings-section">
                <h4>👤 Личная информация</h4>
                <div class="settings-row">
                    <span class="settings-label">Имя:</span>
                    <span class="settings-value">${currentUser.username}</span>
                </div>
                <div class="settings-row">
                    <span class="settings-label">Email:</span>
                    <span class="settings-value">${currentUser.email} ${currentUser.isVerified ? '✅' : '⚠️'}</span>
                </div>
                <div class="settings-row">
                    <span class="settings-label">Телефон:</span>
                    <span class="settings-value">${currentUser.phone || 'Не указан'}</span>
                </div>
                <div class="settings-row">
                    <span class="settings-label">Роль:</span>
                    <span class="settings-value">${currentUser.role === 'admin' ? '👑 Администратор' : '👤 Пользователь'}</span>
                </div>
                <div class="settings-row">
                    <span class="settings-label">Дата регистрации:</span>
                    <span class="settings-value">${new Date(currentUser.createdAt).toLocaleDateString('ru-RU')}</span>
                </div>
            </div>
            
            <div class="settings-section">
                <h4>🔐 Безопасность</h4>
                <div class="settings-row">
                    <span class="settings-label">Email подтверждён:</span>
                    <span class="settings-value">${currentUser.isVerified ? '✅ Да' : '❌ Нет'}</span>
                </div>
                <button onclick="openChangePassword()" class="btn btn-secondary" style="margin-top:1rem;">🔐 Сменить пароль</button>
            </div>
            
            <div class="settings-section">
                <h4>🚪 Действия</h4>
                <button onclick="logout()" class="btn btn-danger">🚪 Выйти из аккаунта</button>
            </div>
        `;
    }
}

// ==================== РЕДАКТИРОВАНИЕ ПРОФИЛЯ ====================
function openEditProfile() {
    const modal = document.createElement('div');
    modal.className = 'modal-overlay';
    modal.id = 'edit-profile-modal';
    modal.innerHTML = `
        <div class="modal-content" style="max-width:550px;">
            <div class="modal-header" style="background:linear-gradient(135deg,#667eea,#764ba2);">
                <h3>✏️ Редактировать профиль</h3>
            </div>
            <div class="modal-body">
                <div id="edit-step-1">
                    <div class="form-group">
                        <label>Имя</label>
                        <input type="text" id="edit-username" value="${currentUser.username}">
                    </div>
                    <div class="form-group">
                        <label>Телефон</label>
                        <input type="tel" id="edit-phone" value="${currentUser.phone || ''}" placeholder="+7 (999) 123-45-67">
                    </div>
                    <div class="form-group">
                        <label>Email</label>
                        <input type="email" id="edit-email" value="${currentUser.email}">
                        <small style="color:#718096;font-size:0.85rem;">При смене email потребуется подтверждение кодом</small>
                    </div>
                    <div id="edit-error" class="error-message"></div>
                </div>
                
                <div id="edit-step-2" style="display:none;">
                    <div style="padding:15px;background:#f0f4ff;border-radius:10px;margin-bottom:15px;">
                        <p style="margin:0;color:#667eea;font-weight:bold;">📧 Email изменён!</p>
                        <p style="margin:5px 0 0 0;font-size:0.9rem;color:#718096;">
                            На <b id="edit-new-email-display"></b> отправлен код подтверждения
                        </p>
                    </div>
                    <div class="form-group">
                        <label>Код из письма</label>
                        <input type="text" id="edit-email-code" placeholder="000000" maxlength="6" style="font-size:1.5rem;letter-spacing:5px;text-align:center;">
                    </div>
                    <div id="edit-code-error" class="error-message"></div>
                </div>
            </div>
            <div class="modal-footer">
                <button onclick="closeEditProfile()" class="btn-modal btn-cancel">Отмена</button>
                <button id="edit-save-btn" onclick="saveProfileStep1()" class="btn-modal btn-delete" style="background:linear-gradient(135deg,#667eea,#764ba2);">💾 Сохранить</button>
                <button id="edit-confirm-btn" onclick="saveProfileStep2()" class="btn-modal btn-delete" style="background:linear-gradient(135deg,#667eea,#764ba2);display:none;">✅ Подтвердить email</button>
            </div>
        </div>
    `;
    document.body.appendChild(modal);
}

function closeEditProfile() {
    const modal = document.getElementById('edit-profile-modal');
    if (modal) modal.remove();
}

async function saveProfileStep1() {
    const username = document.getElementById('edit-username').value.trim();
    const phone = document.getElementById('edit-phone').value.trim();
    const newEmail = document.getElementById('edit-email').value.trim();
    const errorEl = document.getElementById('edit-error');
    
    if (!username) {
        errorEl.textContent = 'Введите имя';
        return;
    }
    
    if (!newEmail) {
        errorEl.textContent = 'Введите email';
        return;
    }
    
    const emailChanged = newEmail !== currentUser.email;
    
    try {
        const profileRes = await fetch(`${API_URL}/auth/profile`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${localStorage.getItem('token')}`
            },
            body: JSON.stringify({ username, phone })
        });
        
        const profileData = await profileRes.json();
        
        if (!profileRes.ok) {
            errorEl.textContent = profileData.message;
            return;
        }
        
        if (!emailChanged) {
            currentUser = profileData.user;
            localStorage.setItem('user', JSON.stringify(currentUser));
            closeEditProfile();
            loadProfile();
            showToast('Профиль обновлён!', 'success');
            return;
        }
        
        const emailRes = await fetch(`${API_URL}/auth/change-email-request`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${localStorage.getItem('token')}`
            },
            body: JSON.stringify({ newEmail, password: '__skip__' })
        });
        
        const emailData = await emailRes.json();
        
        if (!emailRes.ok) {
            if (emailData.message && emailData.message.includes('пароль')) {
                errorEl.textContent = 'Для смены email нужен пароль. Используйте кнопку "Сменить email" в настройках.';
                return;
            }
            errorEl.textContent = emailData.message;
            return;
        }
        
        document.getElementById('edit-step-1').style.display = 'none';
        document.getElementById('edit-step-2').style.display = 'block';
        document.getElementById('edit-new-email-display').textContent = newEmail;
        document.getElementById('edit-save-btn').style.display = 'none';
        document.getElementById('edit-confirm-btn').style.display = 'inline-flex';
        document.getElementById('edit-error').textContent = '';
        
        showToast('Код отправлен на ' + newEmail, 'success');
        
    } catch (err) {
        errorEl.textContent = 'Ошибка подключения';
    }
}

async function saveProfileStep2() {
    const code = document.getElementById('edit-email-code').value.trim();
    const errorEl = document.getElementById('edit-code-error');
    
    if (!code || code.length !== 6) {
        errorEl.textContent = 'Введите 6-значный код';
        return;
    }
    
    try {
        const res = await fetch(`${API_URL}/auth/verify-new-email`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${localStorage.getItem('token')}`
            },
            body: JSON.stringify({ code })
        });
        const data = await res.json();
        
        if (res.ok) {
            currentUser = data.user;
            localStorage.setItem('user', JSON.stringify(currentUser));
            closeEditProfile();
            loadProfile();
            showToast('Профиль обновлён! Email изменён на ' + data.user.email, 'success');
        } else {
            errorEl.textContent = data.message;
        }
    } catch (err) {
        errorEl.textContent = 'Ошибка подключения';
    }
}

// ==================== СМЕНА ПАРОЛЯ ====================
function openChangePassword() {
    const modal = document.createElement('div');
    modal.className = 'modal-overlay';
    modal.id = 'change-password-modal';
    modal.innerHTML = `
        <div class="modal-content" style="max-width:500px;">
            <div class="modal-header" style="background:linear-gradient(135deg,#667eea,#764ba2);">
                <h3>🔐 Смена пароля</h3>
            </div>
            <div class="modal-body">
                <div class="form-group">
                    <label>Текущий пароль</label>
                    <input type="password" id="old-password">
                </div>
                <div class="form-group">
                    <label>Новый пароль (мин. 6 символов)</label>
                    <input type="password" id="new-password" minlength="6">
                </div>
                <div class="form-group">
                    <label>Повторите новый пароль</label>
                    <input type="password" id="confirm-password" minlength="6">
                </div>
            </div>
            <div class="modal-footer">
                <button onclick="closeChangePassword()" class="btn-modal btn-cancel">Отмена</button>
                <button onclick="changePassword()" class="btn-modal btn-delete" style="background:linear-gradient(135deg,#667eea,#764ba2);">🔐 Сменить пароль</button>
            </div>
        </div>
    `;
    document.body.appendChild(modal);
}

function closeChangePassword() {
    const modal = document.getElementById('change-password-modal');
    if (modal) modal.remove();
}

async function changePassword() {
    const oldPassword = document.getElementById('old-password').value;
    const newPassword = document.getElementById('new-password').value;
    const confirmPassword = document.getElementById('confirm-password').value;
    
    if (!oldPassword || !newPassword) {
        showToast('Заполните все поля', 'warning');
        return;
    }
    
    if (newPassword.length < 6) {
        showToast('Пароль должен быть не менее 6 символов', 'warning');
        return;
    }
    
    if (newPassword !== confirmPassword) {
        showToast('Пароли не совпадают', 'warning');
        return;
    }
    
    try {
        const res = await fetch(`${API_URL}/auth/change-password`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${localStorage.getItem('token')}`
            },
            body: JSON.stringify({ oldPassword, newPassword })
        });
        
        const data = await res.json();
        
        if (res.ok) {
            closeChangePassword();
            showToast('Пароль изменён!', 'success');
        } else {
            showToast(data.message, 'error');
        }
    } catch (err) {
        showToast('Ошибка подключения', 'error');
    }
}

// ==================== ДОБАВЛЕНИЕ ТОВАРА ====================
async function handleAddProduct(e) {
    e.preventDefault();
    
    const categorySelect = document.getElementById('product-category').value;
    const customCategory = document.getElementById('custom-category').value.trim();
    const finalCategory = customCategory || categorySelect;
    
    if (!finalCategory) {
        document.getElementById('add-product-error').textContent = 'Выберите или введите категорию';
        return;
    }
    
    const fd = new FormData();
    fd.append('title', document.getElementById('product-title').value);
    fd.append('description', document.getElementById('product-description').value);
    fd.append('price', document.getElementById('product-price').value);
    fd.append('category', finalCategory);
    fd.append('stock', document.getElementById('product-stock').value);
    
    const imgs = document.getElementById('product-images').files;
    for (let i = 0; i < imgs.length; i++) {
        fd.append('images', imgs[i]);
    }
    
    // Отправляем все выбранные ИИ-изображения
    if (selectedImages.length > 0) {
        const mainImage = selectedImages.find(i => i.isMain);
        const allImageUrls = selectedImages.map(i => i.imageUrl);
        
        fd.append('aiImageUrls', JSON.stringify(allImageUrls));
        if (mainImage) {
            fd.append('mainAiImageUrl', mainImage.imageUrl);
        }
    }
    
    try {
        const res = await fetch(`${API_URL}/products`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` },
            body: fd
        });
        const data = await res.json();
        if (res.ok) {
            showToast('Товар успешно добавлен!', 'success');
            document.getElementById('add-product-form').reset();
            document.getElementById('custom-category').value = '';
            document.getElementById('ai-image-preview').innerHTML = '';
            document.getElementById('card-preview').innerHTML = '';
            document.getElementById('selected-images-info').textContent = '';
            selectedImages = [];
            showPage('products');
        } else {
            document.getElementById('add-product-error').textContent = data.message;
        }
    } catch (err) {
        document.getElementById('add-product-error').textContent = 'Ошибка';
    }
}

// ==================== ГАЛЕРЕЯ ИЗОБРАЖЕНИЙ ====================
function renderSelectedImages() {
    const preview = document.getElementById('ai-image-preview');
    const info = document.getElementById('selected-images-info');
    
    if (!preview) return;
    
    if (selectedImages.length === 0) {
        preview.innerHTML = '<p style="color:#718096;font-style:italic;">Сгенерированные изображения появятся здесь</p>';
        if (info) info.textContent = '';
        return;
    }
    
    let html = '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:10px;margin-top:10px;">';
    
    selectedImages.forEach((img, idx) => {
        const isMain = img.isMain;
        html += `
            <div style="position:relative;border:3px solid ${isMain ? '#667eea' : '#e2e8f0'};border-radius:10px;overflow:hidden;background:white;">
                <img src="${img.imageUrl}" style="width:100%;height:150px;object-fit:cover;display:block;">
                <div style="padding:8px;">
                    <p style="font-size:0.8rem;margin:0 0 5px 0;color:#4a5568;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" title="${img.label}">${img.label}</p>
                    <div style="display:flex;gap:5px;flex-wrap:wrap;">
                        ${isMain 
                            ? '<span style="font-size:0.7rem;background:#667eea;color:white;padding:2px 6px;border-radius:8px;">⭐ Основное</span>'
                            : `<button type="button" onclick="setMainImage(${idx})" style="font-size:0.7rem;padding:2px 6px;border:1px solid #667eea;background:white;color:#667eea;border-radius:8px;cursor:pointer;">Сделать основным</button>`
                        }
                        <button type="button" onclick="removeImage(${idx})" style="font-size:0.7rem;padding:2px 6px;border:1px solid #dc3545;background:white;color:#dc3545;border-radius:8px;cursor:pointer;">✕</button>
                    </div>
                </div>
            </div>
        `;
    });
    
    html += '</div>';
    preview.innerHTML = html;
    
    const mainImg = selectedImages.find(i => i.isMain);
    if (info) info.textContent = `Выбрано изображений: ${selectedImages.length} | Основное: ${mainImg ? mainImg.label : 'не выбрано'}`;
}

function setMainImage(idx) {
    selectedImages.forEach((img, i) => img.isMain = (i === idx));
    renderSelectedImages();
}

function removeImage(idx) {
    selectedImages.splice(idx, 1);
    if (!selectedImages.find(i => i.isMain) && selectedImages.length > 0) {
        selectedImages[0].isMain = true;
    }
    renderSelectedImages();
}

function clearGeneratedImages() {
    if (selectedImages.length === 0) return;
    if (!confirm('Удалить все сгенерированные изображения?')) return;
    selectedImages = [];
    renderSelectedImages();
    showToast('Галерея очищена', 'info');
}

// ==================== ИИ: ОПИСАНИЕ ====================
async function generateDescription() {
    const title = document.getElementById('product-title').value;
    const category = document.getElementById('product-category').value;
    if (!title) { showToast('Введите название товара', 'warning'); return; }
    try {
        const res = await fetch(`${API_URL}/ai/generate-description`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${localStorage.getItem('token')}` },
            body: JSON.stringify({ title, category })
        });
        const data = await res.json();
        if (res.ok) document.getElementById('product-description').value = data.description;
        else showToast('ИИ недоступен: ' + data.message, 'error');
    } catch (err) { showToast('Ошибка ИИ', 'error'); }
}

// ==================== ИИ: ОДНА КАРТИНКА ====================
async function generateImage() {
    const title = document.getElementById('product-title').value;
    if (!title) { showToast('Сначала введите название товара', 'warning'); return; }
    
    const preview = document.getElementById('ai-image-preview');
    preview.innerHTML = '<p class="loading">🤖 ИИ рисует картинку... (10-20 секунд)</p>';
    
    try {
        const res = await fetch(`${API_URL}/ai/generate-image`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${localStorage.getItem('token')}` },
            body: JSON.stringify({ prompt: title })
        });
        const data = await res.json();
        
        if (res.ok) {
            selectedImages.push({
                imageUrl: data.imageUrl,
                label: 'Основное фото',
                isMain: selectedImages.length === 0
            });
            renderSelectedImages();
            showToast('Картинка добавлена в галерею!', 'success');
        } else {
            preview.innerHTML = `<p class="error-message">❌ ${data.message}</p>`;
        }
    } catch (err) {
        preview.innerHTML = '<p class="error-message">❌ Ошибка</p>';
    }
}

// ==================== ИИ: НАБОР ИЗ 6 ФОТО ====================
async function generateImageSet() {
    const title = document.getElementById('product-title').value;
    if (!title) { showToast('Сначала введите название товара', 'warning'); return; }
    
    const preview = document.getElementById('ai-image-preview');
    preview.innerHTML = `
        <div style="padding:15px;background:#e7f3ff;border-radius:8px;">
            <p style="font-weight:bold;margin-bottom:10px;">📸 Генерация набора из 6 фото...</p>
            <p style="font-size:0.9rem;color:#666;">Это займёт 1-2 минуты.</p>
        </div>`;
    
    try {
        const res = await fetch(`${API_URL}/ai/generate-image-set`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${localStorage.getItem('token')}` },
            body: JSON.stringify({ productName: title })
        });
        const data = await res.json();
        
        if (res.ok && data.images) {
            const isFirstBatch = selectedImages.length === 0;
            
            data.images.forEach((img, idx) => {
                if (img.imageUrl) {
                    selectedImages.push({
                        imageUrl: img.imageUrl,
                        label: img.label || `Фото ${idx + 1}`,
                        isMain: isFirstBatch && idx === 0
                    });
                }
            });
            
            renderSelectedImages();
            const successCount = data.images.filter(i => i.imageUrl).length;
            showToast(`Добавлено ${successCount} фото в галерею!`, 'success');
        } else {
            preview.innerHTML = `<p class="error-message">❌ ${data.message || 'Ошибка'}</p>`;
        }
    } catch (err) {
        preview.innerHTML = '<p class="error-message">❌ Ошибка подключения</p>';
    }
}

// ==================== ГЕНЕРАЦИЯ ПО ПРОМПТУ ====================
async function generateFromPrompt() {
    const prompt = document.getElementById('card-prompt').value.trim();
    const styleSelect = document.getElementById('card-style');
    const style = styleSelect ? styleSelect.value : 'realistic';
    
    if (!prompt) { showToast('Введите описание товара', 'warning'); return; }
    
    const preview = document.getElementById('card-preview');
    preview.innerHTML = '<p class="loading">🎨 Генерируем картинку... (10-20 секунд)</p>';
    
    const stylePrompts = {
        realistic: 'professional product photo, studio lighting, white background, high quality, detailed, photorealistic, 8k',
        minimal: 'minimalist product photo, clean white background, soft shadows, elegant, modern',
        lifestyle: 'lifestyle product photo, natural environment, warm lighting, realistic, cozy atmosphere',
        dark: 'dramatic product photo, dark background, cinematic lighting, moody, professional',
        creative: 'creative product photo, colorful background, artistic composition, vibrant, eye-catching'
    };
    
    const promptLower = prompt.toLowerCase();
    let englishKeywords = [];
    for (const [russian, english] of Object.entries(PRODUCT_TRANSLATIONS)) {
        if (promptLower.includes(russian)) englishKeywords.push(english);
    }
    
    let finalPrompt = prompt;
    if (englishKeywords.length > 0) finalPrompt = `${prompt} (${englishKeywords.join(', ')})`;
    finalPrompt = `${finalPrompt}, ${stylePrompts[style]}`;
    
    try {
        const res = await fetch(`${API_URL}/ai/generate-image`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${localStorage.getItem('token')}` },
            body: JSON.stringify({ prompt: finalPrompt })
        });
        const data = await res.json();
        
        if (res.ok) {
            selectedImages.push({
                imageUrl: data.imageUrl,
                label: `Промпт: ${prompt.substring(0, 30)}${prompt.length > 30 ? '...' : ''}`,
                isMain: selectedImages.length === 0
            });
            renderSelectedImages();
            
            preview.innerHTML = `
                <div style="text-align:center;">
                    <img src="${data.imageUrl}" style="max-width:300px;border-radius:12px;box-shadow:0 8px 24px rgba(0,0,0,0.15);">
                    <p style="margin-top:10px;color:#28a745;">✅ Добавлено в галерею!</p>
                    <button type="button" onclick="generateFromPrompt()" class="btn btn-secondary btn-small" style="margin-top:10px;">🔄 Ещё раз</button>
                </div>
            `;
            showToast('Картинка добавлена в галерею!', 'success');
        } else {
            preview.innerHTML = `<p class="error-message">❌ ${data.message}</p>`;
        }
    } catch (err) {
        preview.innerHTML = '<p class="error-message">❌ Ошибка подключения</p>';
    }
}

// ==================== УДАЛЕНИЕ ТОВАРА (ПОЛЬЗОВАТЕЛЬ) ====================
async function deleteProduct(id) {
    if (!confirm('Удалить товар?')) return;
    const res = await fetch(`${API_URL}/products/${id}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
    });
    if (res.ok) { showToast('Товар удалён', 'success'); showPage('products'); }
}

// ==================== АДМИН-ПАНЕЛЬ ====================
async function loadAdminPanel() {
    if (!currentUser) { showToast('Войдите в аккаунт', 'warning'); showPage('login'); return; }
    if (currentUser.role !== 'admin') { 
        showToast('Нет доступа. Требуется роль администратора.', 'error');
        showPage('home'); 
        return; 
    }
    showAdminTab('users');
}

async function showAdminTab(tab) {
    try {
        document.querySelectorAll('.page').forEach(p => p.style.display = 'none');
        const adminPage = document.getElementById('admin-page');
        if (!adminPage) return;
        adminPage.style.display = 'block';

        // Сбрасываем стили всех вкладок
const allTabs = document.querySelectorAll('#admin-page .tab-btn');
allTabs.forEach(btn => {
    btn.style.background = '#e2e8f0';
    btn.style.color = '#2d3748';
    btn.style.fontWeight = 'normal';
});

// Подсвечиваем активную вкладку
const activeTab = document.getElementById(`admin-${tab}-tab`);
if (activeTab) {
    activeTab.style.background = '#667eea';
    activeTab.style.color = 'white';
    activeTab.style.fontWeight = '600';
}

        const content = document.getElementById('admin-content');
        if (!content) return;
        content.innerHTML = '<p class="loading">Загрузка...</p>';

        const headers = { 'Authorization': `Bearer ${localStorage.getItem('token')}` };

        if (tab === 'users') {
            const res = await fetch(`${API_URL}/admin/users`, { headers });
            
            if (!res.ok) {
                const err = await res.json().catch(() => ({ message: 'Ошибка сервера' }));
                content.innerHTML = `<p class="error-message">❌ ${err.message}</p>`;
                return;
            }
            
            const users = await res.json();
            
            let usersHTML = '<div style="display:flex;flex-direction:column;gap:1rem;">';
            users.forEach(u => {
                const initial = u.username.charAt(0).toUpperCase();
                const isAdmin = u.role === 'admin';
                const dateStr = new Date(u.createdAt).toLocaleDateString('ru-RU');
                const safeUsername = u.username.replace(/'/g, "\\'").replace(/"/g, '\\"');
                
                usersHTML += `
                    <div style="display:flex;align-items:center;gap:1rem;padding:1.2rem;background:#f8fafc;border-radius:12px;border:1px solid #e2e8f0;">
                        <div style="width:55px;height:55px;min-width:55px;border-radius:50%;background:linear-gradient(135deg,#667eea,#764ba2);color:white;display:flex;align-items:center;justify-content:center;font-size:1.5rem;font-weight:bold;flex-shrink:0;">${initial}</div>
                        <div style="flex:1;min-width:0;cursor:pointer;" onclick="viewUser('${u._id}')">
                            <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;">
                                <span style="font-weight:600;color:#2d3748;font-size:1.05rem;">${u.username}</span>
                                ${isAdmin ? '<span style="background:#667eea;color:white;padding:2px 10px;border-radius:12px;font-size:0.75rem;">Админ</span>' : ''}
                            </div>
                            <div style="color:#718096;font-size:0.9rem;margin-bottom:3px;">${u.email}</div>
                            <div style="color:#a0aec0;font-size:0.8rem;">📅 ${dateStr} | 🔗 Клик — посмотреть товары</div>
                        </div>
                        ${isAdmin 
                            ? '<span style="color:#28a745;font-size:0.9rem;flex-shrink:0;">🛡 Защищён</span>' 
                            : `<button onclick="openDeleteUserModal('${u._id}', '${safeUsername}')" style="padding:0.5rem 1rem;background:#dc3545;color:white;border:none;border-radius:20px;cursor:pointer;font-size:0.9rem;flex-shrink:0;">🗑 Удалить</button>`
                        }
                    </div>
                `;
            });
            usersHTML += '</div>';
            
            content.innerHTML = `<h3 style="margin-bottom:1.5rem;color:#2d3748;">👥 Всего пользователей: ${users.length}</h3>${usersHTML}`;
            
        } else if (tab === 'products') {
            const res = await fetch(`${API_URL}/admin/products`, { headers });
            
            if (!res.ok) {
                const err = await res.json().catch(() => ({ message: 'Ошибка сервера' }));
                content.innerHTML = `<p class="error-message">❌ ${err.message}</p>`;
                return;
            }
            
            const products = await res.json();
            
            let productsHTML = '<div style="display:flex;flex-direction:column;gap:1rem;">';
            products.forEach(p => {
                const imgSrc = p.images && p.images[0] ? 'http://localhost:5000' + p.images[0] : 'https://via.placeholder.com/80';
                const safeTitle = p.title.replace(/'/g, "\\'").replace(/"/g, '\\"');
                
                productsHTML += `
                    <div style="display:flex;align-items:center;gap:1rem;padding:1rem;background:#f8fafc;border-radius:10px;border:1px solid #e2e8f0;">
                        <img src="${imgSrc}" style="width:80px;height:80px;min-width:80px;min-height:80px;object-fit:cover;border-radius:8px;flex-shrink:0;">
                        <div style="flex:1;min-width:0;">
                            <div style="font-weight:600;color:#2d3748;margin-bottom:5px;">${p.title}</div>
                            <div style="display:flex;gap:1rem;flex-wrap:wrap;font-size:0.85rem;color:#718096;">
                                <span style="color:#667eea;font-weight:bold;">${Number(p.price).toLocaleString('ru-RU')} ₽</span>
                                <span>${p.category}</span>
                                <span>Продавец: ${p.seller?.username || 'Неизвестно'}</span>
                            </div>
                        </div>
                        <button onclick="openDeleteProductModal('${p._id}', '${safeTitle}')" style="padding:0.5rem 1rem;background:#dc3545;color:white;border:none;border-radius:20px;cursor:pointer;font-size:0.9rem;flex-shrink:0;">🗑 Удалить</button>
                    </div>
                `;
            });
            productsHTML += '</div>';
            
            content.innerHTML = `<h3 style="margin-bottom:1.5rem;color:#2d3748;">📦 Всего товаров: ${products.length}</h3>${productsHTML}`;
            
        } else if (tab === 'pickup') {
            const res = await fetch(`${API_URL}/pickup-points/admin/all`, { headers });
            
            if (!res.ok) {
                const err = await res.json().catch(() => ({ message: 'Ошибка сервера' }));
                content.innerHTML = `<p class="error-message">❌ ${err.message}</p>`;
                return;
            }
            
            const points = await res.json();
            
            let html = `
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1.5rem;">
                    <h3 style="margin:0;color:#2d3748;">🏪 Всего ПВЗ: ${points.length}</h3>
                    <button onclick="openAddPickupModal()" class="btn btn-primary">+ Добавить ПВЗ</button>
                </div>
            `;
            
            if (points.length === 0) {
                html += '<p style="color:#718096;">ПВЗ ещё не добавлены</p>';
            } else {
                html += '<div style="display:flex;flex-direction:column;gap:1rem;">';
                points.forEach(p => {
                    html += `
                        <div style="display:flex;align-items:center;gap:1rem;padding:1rem;background:#f8fafc;border-radius:10px;border:1px solid #e2e8f0;">
                            <div style="width:50px;height:50px;min-width:50px;border-radius:10px;background:linear-gradient(135deg,#667eea,#764ba2);color:white;display:flex;align-items:center;justify-content:center;font-size:1.5rem;flex-shrink:0;">🏪</div>
                            <div style="flex:1;min-width:0;">
                                <div style="font-weight:600;color:#2d3748;margin-bottom:5px;">${p.name}</div>
                                <div style="display:flex;gap:1rem;flex-wrap:wrap;font-size:0.85rem;color:#718096;">
                                    <span>📍 ${p.city}, ${p.address}</span>
                                    ${p.phone ? `<span>📞 ${p.phone}</span>` : ''}
                                    <span>🕐 ${p.workingHours}</span>
                                </div>
                                <div style="margin-top:5px;">
                                    <span class="badge ${p.isActive ? 'badge-admin' : 'badge-user'}" style="font-size:0.75rem;">
                                        ${p.isActive ? '✅ Активен' : '❌ Отключён'}
                                    </span>
                                </div>
                            </div>
                            <button onclick="togglePickupStatus('${p._id}', ${!p.isActive})" class="btn btn-secondary btn-small" style="margin-right:5px;">
                                ${p.isActive ? '⏸ Отключить' : '▶️ Включить'}
                            </button>
                            <button onclick="deletePickup('${p._id}', '${p.name.replace(/'/g, "\\'")}')" class="btn btn-danger btn-small">🗑</button>
                        </div>
                    `;
                });
                html += '</div>';
            }
            
            content.innerHTML = html;
        }
    } catch (err) {
        console.error('❌ Ошибка в showAdminTab:', err);
        const content = document.getElementById('admin-content');
        if (content) content.innerHTML = `<p class="error-message">❌ Ошибка: ${err.message}</p>`;
    }
}

async function viewUser(userId) {
    document.querySelectorAll('.page').forEach(p => p.style.display = 'none');
    document.getElementById('user-view-page').style.display = 'block';
    
    const content = document.getElementById('user-view-content');
    content.innerHTML = '<p class="loading">Загрузка...</p>';
    
    const headers = { 'Authorization': `Bearer ${localStorage.getItem('token')}` };
    
    try {
        const userRes = await fetch(`${API_URL}/admin/users`, { headers });
        const users = await userRes.json();
        const user = users.find(u => u._id === userId);
        
        if (!user) {
            content.innerHTML = '<p>Пользователь не найден</p>';
            return;
        }
        
        const productsRes = await fetch(`${API_URL}/products?seller=${userId}`, { headers });
        const productsData = await productsRes.json();
        const products = productsData.products || [];
        
        let productsHTML = '';
        if (products.length === 0) {
            productsHTML = '<p>Нет товаров</p>';
        } else {
            productsHTML = '<div style="display:flex;flex-direction:column;gap:1rem;">';
            products.forEach(p => {
                const imgSrc = p.images && p.images[0] ? 'http://localhost:5000' + p.images[0] : 'https://via.placeholder.com/80';
                const safeTitle = p.title.replace(/'/g, "\\'").replace(/"/g, '\\"');
                productsHTML += `
                    <div style="display:flex;align-items:center;gap:1rem;padding:1rem;background:#f8fafc;border-radius:10px;border:1px solid #e2e8f0;">
                        <img src="${imgSrc}" style="width:80px;height:80px;min-width:80px;min-height:80px;object-fit:cover;border-radius:8px;flex-shrink:0;">
                        <div style="flex:1;min-width:0;">
                            <div style="font-weight:600;color:#2d3748;margin-bottom:5px;">${p.title}</div>
                            <div style="display:flex;gap:1rem;flex-wrap:wrap;font-size:0.85rem;color:#718096;">
                                <span style="color:#667eea;font-weight:bold;font-size:1.1rem;">${Number(p.price).toLocaleString('ru-RU')} ₽</span>
                                <span>${p.category}</span>
                            </div>
                        </div>
                        <button onclick="openDeleteProductModal('${p._id}', '${safeTitle}')" style="padding:0.5rem 1rem;background:#dc3545;color:white;border:none;border-radius:20px;cursor:pointer;font-size:0.9rem;flex-shrink:0;">🗑 Удалить</button>
                    </div>
                `;
            });
            productsHTML += '</div>';
        }
        
        content.innerHTML = `
            <button onclick="showAdminTab('users')" style="padding:0.5rem 1rem;background:#6c757d;color:white;border:none;border-radius:20px;cursor:pointer;margin-bottom:1rem;">← Назад</button>
            <div style="display:flex;align-items:center;gap:1rem;margin-bottom:2rem;padding:1.5rem;background:#f8fafc;border-radius:12px;">
                <div style="width:70px;height:70px;border-radius:50%;background:linear-gradient(135deg,#667eea,#764ba2);color:white;display:flex;align-items:center;justify-content:center;font-size:2rem;font-weight:bold;flex-shrink:0;">${user.username.charAt(0).toUpperCase()}</div>
                <div>
                    <h3 style="margin:0;color:#2d3748;">${user.username}</h3>
                    <p style="margin:5px 0;color:#718096;">${user.email}</p>
                    <p style="margin:5px 0;color:#a0aec0;font-size:0.9rem;">Регистрация: ${new Date(user.createdAt).toLocaleDateString('ru-RU')}</p>
                </div>
            </div>
            <h4 style="margin-bottom:1rem;color:#2d3748;">📦 Товары (${products.length})</h4>
            ${productsHTML}
        `;
    } catch (err) {
        content.innerHTML = '<p class="error-message">Ошибка</p>';
    }
}

// ==================== МОДАЛЬНЫЕ ОКНА УДАЛЕНИЯ ====================
function openDeleteUserModal(userId, username) {
    const modal = document.createElement('div');
    modal.className = 'modal-overlay';
    modal.innerHTML = `
        <div class="modal-content modal-delete">
            <div class="modal-header">
                <div class="modal-icon">🗑</div>
                <h3>Удаление пользователя</h3>
            </div>
            <div class="modal-body">
                <div class="user-preview">
                    <div class="user-avatar-small">${username.charAt(0).toUpperCase()}</div>
                    <div class="user-name-delete">${username}</div>
                </div>
                <div class="warning-box">⚠️ Все его товары тоже будут удалены!</div>
                <div class="form-group">
                    <label>Причина удаления:</label>
                    <select id="delete-reason-select" onchange="handleReasonSelect(this, 'delete-reason-custom')">
                        <option value="">-- Выберите причину --</option>
                        ${DELETE_REASONS_USERS.map(r => `<option value="${r}">${r}</option>`).join('')}
                    </select>
                </div>
                <div class="form-group">
                    <label>Или укажите свою причину:</label>
                    <input type="text" id="delete-reason-custom" placeholder="Своя причина...">
                </div>
            </div>
            <div class="modal-footer">
                <button onclick="closeModal()" class="btn-modal btn-cancel">Отмена</button>
                <button onclick="confirmDeleteUser('${userId}', '${username.replace(/'/g, "\\'")}')" class="btn-modal btn-delete">Удалить</button>
            </div>
        </div>
    `;
    document.body.appendChild(modal);
}

function openDeleteProductModal(productId, productName) {
    const modal = document.createElement('div');
    modal.className = 'modal-overlay';
    modal.innerHTML = `
        <div class="modal-content modal-delete">
            <div class="modal-header">
                <div class="modal-icon">🗑</div>
                <h3>Удаление товара</h3>
            </div>
            <div class="modal-body">
                <div class="product-preview">
                    <div class="product-name-delete">${productName}</div>
                </div>
                <div class="form-group">
                    <label>Причина удаления:</label>
                    <select id="delete-reason-select" onchange="handleReasonSelect(this, 'delete-reason-custom')">
                        <option value="">-- Выберите причину --</option>
                        ${DELETE_REASONS_PRODUCTS.map(r => `<option value="${r}">${r}</option>`).join('')}
                    </select>
                </div>
                <div class="form-group">
                    <label>Или укажите свою причину:</label>
                    <input type="text" id="delete-reason-custom" placeholder="Своя причина...">
                </div>
            </div>
            <div class="modal-footer">
                <button onclick="closeModal()" class="btn-modal btn-cancel">Отмена</button>
                <button onclick="confirmDeleteProduct('${productId}', '${productName.replace(/'/g, "\\'")}')" class="btn-modal btn-delete">Удалить</button>
            </div>
        </div>
    `;
    document.body.appendChild(modal);
}

function handleReasonSelect(select, customId) {
    const customInput = document.getElementById(customId);
    if (select.value === 'Другая причина') {
        customInput.focus();
    } else if (select.value) {
        customInput.value = select.value;
    }
}

function closeModal() {
    const modal = document.querySelector('.modal-overlay');
    if (modal) modal.remove();
}

async function confirmDeleteProduct(productId, productName) {
    const reason = document.getElementById('delete-reason-custom').value.trim();
    if (!reason) {
        showToast('Выберите или укажите причину удаления', 'warning');
        return;
    }
    
    try {
        const res = await fetch(`${API_URL}/admin/products/${productId}`, {
            method: 'DELETE',
            headers: { 
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${localStorage.getItem('token')}`
            },
            body: JSON.stringify({ reason })
        });
        const data = await res.json();
        
        closeModal();
        
        if (res.ok) {
            showToast(`Товар "${productName}" удалён!`, 'success', 4000);
            showAdminTab('products');
        } else {
            showToast(data.message, 'error');
        }
    } catch (err) {
        showToast('Ошибка удаления', 'error');
    }
}

async function confirmDeleteUser(userId, username) {
    const reason = document.getElementById('delete-reason-custom').value.trim();
    if (!reason) {
        showToast('Выберите или укажите причину удаления', 'warning');
        return;
    }
    
    if (!confirm(`Удалить пользователя "${username}"?\nПричина: ${reason}\n\nВсе его товары тоже будут удалены!`)) {
        return;
    }
    
    try {
        const res = await fetch(`${API_URL}/admin/users/${userId}`, {
            method: 'DELETE',
            headers: { 
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${localStorage.getItem('token')}`
            },
            body: JSON.stringify({ reason })
        });
        const data = await res.json();
        
        closeModal();
        
        if (res.ok) {
            showToast(`Пользователь "${username}" удалён!`, 'success', 4000);
            showAdminTab('users');
        } else {
            showToast(data.message, 'error');
        }
    } catch (err) {
        showToast('Ошибка удаления', 'error');
    }
}

async function toggleUserRole(userId, username, newRole) {
    const roleText = newRole === 'admin' ? 'администратором' : 'обычным пользователем';
    if (!confirm(`Сделать "${username}" ${roleText}?`)) return;
    
    try {
        const res = await fetch(`${API_URL}/admin/users/${userId}/role`, {
            method: 'PUT',
            headers: { 
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${localStorage.getItem('token')}`
            },
            body: JSON.stringify({ role: newRole })
        });
        const data = await res.json();
        
        if (res.ok) {
            showToast(`"${username}" теперь ${roleText}!`, 'success');
            showAdminTab('users');
        } else {
            showToast(data.message, 'error');
        }
    } catch (err) {
        showToast('Ошибка изменения роли', 'error');
    }
}

// ==================== АДМИН: УПРАВЛЕНИЕ ПВЗ ====================
function openAddPickupModal() {
    const modal = document.createElement('div');
    modal.className = 'modal-overlay';
    modal.id = 'add-pickup-modal';
    modal.innerHTML = `
        <div class="modal-content" style="max-width:500px;">
            <div class="modal-header" style="background:linear-gradient(135deg,#667eea,#764ba2);">
                <h3>🏪 Добавить ПВЗ</h3>
            </div>
            <div class="modal-body">
                <div class="form-group">
                    <label>Название *</label>
                    <input type="text" id="pickup-name" placeholder="Например: ПВЗ Центральный">
                </div>
                <div class="form-group">
                    <label>Город *</label>
                    <input type="text" id="pickup-city" placeholder="Москва">
                </div>
                <div class="form-group">
                    <label>Адрес *</label>
                    <input type="text" id="pickup-address" placeholder="ул. Ленина, д. 10">
                </div>
                <div class="form-group">
                    <label>Телефон</label>
                    <input type="tel" id="pickup-phone" placeholder="+7 (999) 123-45-67">
                </div>
                <div class="form-group">
                    <label>Часы работы</label>
                    <input type="text" id="pickup-hours" value="Пн-Вс 9:00-21:00">
                </div>
                <div id="pickup-error" class="error-message"></div>
            </div>
            <div class="modal-footer">
                <button onclick="document.getElementById('add-pickup-modal').remove()" class="btn-modal btn-cancel">Отмена</button>
                <button onclick="savePickup()" class="btn-modal btn-delete" style="background:linear-gradient(135deg,#667eea,#764ba2);">💾 Сохранить</button>
            </div>
        </div>
    `;
    document.body.appendChild(modal);
}

async function savePickup() {
    const name = document.getElementById('pickup-name').value.trim();
    const city = document.getElementById('pickup-city').value.trim();
    const address = document.getElementById('pickup-address').value.trim();
    const phone = document.getElementById('pickup-phone').value.trim();
    const workingHours = document.getElementById('pickup-hours').value.trim();
    const errorEl = document.getElementById('pickup-error');
    
    if (!name || !city || !address) {
        errorEl.textContent = 'Заполните обязательные поля';
        return;
    }
    
    try {
        const res = await fetch(`${API_URL}/pickup-points`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${localStorage.getItem('token')}`
            },
            body: JSON.stringify({ name, city, address, phone, workingHours })
        });
        
        const data = await res.json();
        
        if (res.ok) {
            document.getElementById('add-pickup-modal').remove();
            showToast('ПВЗ добавлен!', 'success');
            showAdminTab('pickup');
        } else {
            errorEl.textContent = data.message;
        }
    } catch (err) {
        errorEl.textContent = 'Ошибка подключения';
    }
}

async function togglePickupStatus(id, newStatus) {
    try {
        const res = await fetch(`${API_URL}/pickup-points/${id}`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${localStorage.getItem('token')}`
            },
            body: JSON.stringify({ isActive: newStatus })
        });
        
        if (res.ok) {
            showToast(newStatus ? 'ПВЗ активирован' : 'ПВЗ отключён', 'success');
            showAdminTab('pickup');
        } else {
            const data = await res.json();
            showToast(data.message, 'error');
        }
    } catch (err) {
        showToast('Ошибка', 'error');
    }
}

async function deletePickup(id, name) {
    if (!confirm(`Удалить ПВЗ "${name}"?`)) return;
    
    try {
        const res = await fetch(`${API_URL}/pickup-points/${id}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
        });
        
        if (res.ok) {
            showToast('ПВЗ удалён', 'success');
            showAdminTab('pickup');
        } else {
            const data = await res.json();
            showToast(data.message, 'error');
        }
    } catch (err) {
        showToast('Ошибка', 'error');
    }
}

// ==================== ПОИСК ИЗ ШАПКИ ====================
function searchFromHeader(event) {
    if (event.key === 'Enter') {
        const query = document.getElementById('header-search-input').value;
        showPage('products');
        setTimeout(() => {
            const searchInput = document.getElementById('search-input');
            if (searchInput) {
                searchInput.value = query;
                loadProducts();
            }
        }, 100);
    }
}