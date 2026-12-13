// Monkeyz Store – frontend/store.js (loaded by store.html)

const API_URL = "/api";

// Console logging for store data
function storeLog(label, data) {
    console.log("%c[STORE] " + label, "color:#667eea;font-weight:bold", data ?? "");
}

// Sizes offered for every shirt
const SIZES = ["M", "L", "XL", "XXL"];

// Shown if a photo is missing (built in, so it never shows a broken icon)
const PLACEHOLDER_IMAGE = "data:image/svg+xml;utf8," + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><rect width="200" height="200" fill="#f4f4f6"/>' +
    '<path d="M70 50l-35 20 12 28 15-7v59h76V91l15 7 12-28-35-20c-5 10-15 16-27 16s-22-6-28-16z" fill="#cfd2e6"/>' +
    '<text x="100" y="185" font-family="Arial" font-size="13" text-anchor="middle" fill="#999">Image not found</text></svg>');

// --------------------------------------------
// Built-in product list.
// Used when the Store table is empty or the API is down.
// The same rows are in seed_store.sql for the database.
// --------------------------------------------
const DEFAULT_PRODUCTS = [
   { ProductId: 1, ProductName: "Paradise Wings Tee (Brown)",    Price: 10, Quantity: 20, ImageUrl: "/2.png", BackImageUrl: "/3.png" },
    { ProductId: 2, ProductName: "Best Quality Tee (Grey)",       Price: 10, Quantity: 25, ImageUrl: "/4.png" },
    { ProductId: 3, ProductName: "Tiger Face Tee (Black)",        Price: 699, Quantity: 20, ImageUrl: "/5.png" },
    { ProductId: 4, ProductName: "Off The Grid Tee (Sky Blue)",   Price: 549, Quantity: 30, ImageUrl: "/6.png" },
    { ProductId: 5, ProductName: "Rock Hand Tee (White)",         Price: 549, Quantity: 25, ImageUrl: "/7.png" },
    { ProductId: 6, ProductName: "Rock Hand Tee (Orange)",        Price: 549, Quantity: 25, ImageUrl: "/8.png" },
    { ProductId: 7, ProductName: "Let's Do This Tee (Red)",       Price: 599, Quantity: 20, ImageUrl: "/9.png" },
    { ProductId: 8, ProductName: "Geo Wolf Oversized Tee (Teal)", Price: 899, Quantity: 15, ImageUrl: "/10.png" },
    { ProductId: 9, ProductName: "Surf Rider Tee (Grey)",         Price: 649, Quantity: 20, ImageUrl: "/1.png" }
];


// Remove anything from the saved cart that is not one of our tees
// (e.g. "Monkeyz Hoodie" added earlier)
function cleanCart(extraNames = []) {
    const names = DEFAULT_PRODUCTS.map((d) => d.ProductName.toLowerCase()).concat(extraNames);
    const cart = getCart();
    const tees = cart.filter((i) => names.includes((i.name || "").toLowerCase()));
    if (tees.length !== cart.length) {
        localStorage.setItem("cart", JSON.stringify(tees));
        console.log("Removed", cart.length - tees.length, "non-tee item(s) from the cart.");
    }
}

const grid = document.getElementById("product-grid");
const statusBox = document.getElementById("status");
let statusTimer = null;


// ============================================
// HELPERS
// ============================================

function getCurrentUser() {
    try { return JSON.parse(localStorage.getItem("user")); }
    catch (err) { return null; }
}

function getCart() {
    try {
        const cart = JSON.parse(localStorage.getItem("cart")) || [];
        return Array.isArray(cart) ? cart : [];
    } catch (err) {
        return [];
    }
}

function saveCartLocal(cart) {
    localStorage.setItem("cart", JSON.stringify(cart));
}

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });

function formatRupees(amount) {
    return inr.format(Number(amount || 0));
}

function showStatus(text, withCartLink) {
    statusBox.textContent = text;
    if (withCartLink) {
        const link = document.createElement("a");
        link.href = "cart.html";
        link.textContent = "View cart →";
        statusBox.appendChild(link);
    }
    statusBox.classList.add("show");
    clearTimeout(statusTimer);
    statusTimer = setTimeout(() => statusBox.classList.remove("show"), 3000);
}


// ============================================
// USER (name + logout)
// ============================================

function renderUser() {
    const box = document.getElementById("user-box");
    const user = getCurrentUser();

    if (!user) {
        box.innerHTML = '<a href="login.html">Login</a>';
        return;
    }

    box.textContent = "Hi, " + (user.name || user.email) + " ";

    const logoutBtn = document.createElement("button");
    logoutBtn.id = "logout-btn";
    logoutBtn.type = "button";
    logoutBtn.textContent = "Logout";
    logoutBtn.addEventListener("click", () => {
        localStorage.removeItem("user");
        localStorage.removeItem("cart");
        window.location.href = "login.html";
    });

    box.appendChild(logoutBtn);
}


// ============================================
// LOAD PRODUCTS (Store table, else built-in list)
// ============================================

async function loadProducts() {

    grid.innerHTML = '<p class="message">Loading products...</p>';

    // The shop always shows OUR tees (with our photos).
    // The Store table is only used to update price / stock / id
    // for a tee with the same name. Other rows (hoodies, caps,
    // test items like "Monkeyz ...") are ignored.
    let dbRows = [];
    let storeLoaded = false;

    try {
        const response = await fetch(API_URL + "/store");
        const data = await response.json().catch(() => null);
        if (!response.ok) throw new Error((data && data.message) || "HTTP " + response.status);
        dbRows = Array.isArray(data) ? data : [];
        storeLoaded = true;
    } catch (error) {
        console.warn("Could not load the Store table – using built-in prices/stock:", error.message);
    }

    const products = DEFAULT_PRODUCTS.map((tee) => {
        const row = dbRows.find((r) => (r.ProductName || "").trim().toLowerCase() === tee.ProductName.toLowerCase());
        if (!row) return tee;
        return {
            ...tee,
            ProductId: row.ProductId ?? row.StoreId ?? tee.ProductId,
            Price: row.Price ?? tee.Price,
            Quantity: row.Quantity ?? tee.Quantity
        };
    });

    // T-shirts added from the admin panel (photo in /uploads/)
    // are shown first, newest on top.
    const adminProducts = dbRows.filter((r) =>
        String(r.ImageUrl || "").startsWith("/uploads/") &&
        !products.some((p) => p.ProductName.toLowerCase() === (r.ProductName || "").trim().toLowerCase())
    );
    products.unshift(...adminProducts);

    storeLog("Store table rows from server: " + dbRows.length + (storeLoaded ? "" : " (server not reachable – using built-in list)"));
    storeLog("T-shirts added from admin panel: " + adminProducts.length);
    if (adminProducts.length) {
        console.table(adminProducts.map((r) => ({
            StoreId: r.StoreId, Name: r.ProductName, Price: Number(r.Price),
            Stock: r.Quantity, Sizes: r.Size, Image: r.ImageUrl
        })));
    }
    storeLog("Total T-shirts shown on store: " + products.length);

    // Only clean the cart once we know the full product list
    if (storeLoaded) {
        cleanCart(adminProducts.map((r) => (r.ProductName || "").trim().toLowerCase()));
        updateCartCount();
    }

    const skipped = dbRows.filter((r) => !products.some((p) => p.ProductName.toLowerCase() === (r.ProductName || "").trim().toLowerCase()));
    if (skipped.length) console.log("Ignored Store rows (not in the tee list):", skipped.map((r) => r.ProductName));

    grid.innerHTML = "";
    products.forEach(renderProduct);
}


// ============================================
// RENDER ONE PRODUCT CARD
// ============================================

function renderProduct(p) {

    const id = p.ProductId ?? p.StoreId;
    const price = Number(p.Price) || 0;
    const stockCount = Number(p.Quantity) || 0;

    // Back image: from DB column or the built-in list
    const local = DEFAULT_PRODUCTS.find((d) => d.ProductName === p.ProductName);
    const frontImage = (local && local.ImageUrl) || p.ImageUrl || "";
    const backImage = p.BackImageUrl || (local && local.BackImageUrl) || "";

    // Sizes chosen in the admin panel (e.g. "M,L,XL"), else the default list
    const sizeList = String(p.Size || "").includes(",")
        ? p.Size.split(",").map((s) => s.trim()).filter(Boolean)
        : SIZES;
    let selectedSize = sizeList.includes(p.Size) ? p.Size : (sizeList.includes("M") ? "M" : sizeList[0]);
    let qty = 1;

    const card = document.createElement("div");
    card.className = "product-card";

    // ---- Image (front, plus back on hover if available)
    const wrap = document.createElement("div");
    wrap.className = "img-wrap" + (backImage ? " has-back" : "");

    const front = makeImg(frontImage, p.ProductName, "img-front");
    wrap.appendChild(front);

    if (backImage) {
        wrap.appendChild(makeImg(backImage, p.ProductName + " back", "img-back"));
        const flipBtn = document.createElement("button");
        flipBtn.type = "button";
        flipBtn.className = "flip-hint";
        flipBtn.textContent = "↻ View back";
        flipBtn.addEventListener("click", () => {
            const flipped = wrap.classList.toggle("flipped");
            flipBtn.textContent = flipped ? "↻ View front" : "↻ View back";
        });
        wrap.appendChild(flipBtn);
    }
    card.appendChild(wrap);

    // ---- Name
    const title = document.createElement("h3");
    title.textContent = p.ProductName;
    card.appendChild(title);

    // ---- Price
    const priceEl = document.createElement("div");
    priceEl.className = "price";
    priceEl.textContent = formatRupees(price);
    card.appendChild(priceEl);

    // ---- Stock
    const stock = document.createElement("div");
    stock.className = "stock" + (stockCount > 0 ? "" : " out");
    stock.textContent = stockCount > 0 ? stockCount + " in stock" : "Out of stock";
    card.appendChild(stock);

    // ---- Sizes
    const sizeLabel = document.createElement("div");
    sizeLabel.className = "label";
    sizeLabel.textContent = "Size";
    card.appendChild(sizeLabel);

    const sizes = document.createElement("div");
    sizes.className = "sizes";

    sizeList.forEach((s) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "size-btn" + (s === selectedSize ? " active" : "");
        b.textContent = s;
        b.addEventListener("click", () => {
            selectedSize = s;
            sizes.querySelectorAll(".size-btn").forEach((x) => x.classList.toggle("active", x === b));
            refreshInCart();
        });
        sizes.appendChild(b);
    });
    card.appendChild(sizes);

    // ---- Quantity stepper
    const qtyLabel = document.createElement("div");
    qtyLabel.className = "label";
    qtyLabel.textContent = "Quantity";
    card.appendChild(qtyLabel);

    const qtyRow = document.createElement("div");
    qtyRow.className = "qty-row";

    const stepper = document.createElement("div");
    stepper.className = "stepper";

    const minus = document.createElement("button");
    minus.type = "button";
    minus.textContent = "−";

    const qtyText = document.createElement("span");

    const plus = document.createElement("button");
    plus.type = "button";
    plus.textContent = "+";

    stepper.append(minus, qtyText, plus);

    const lineTotal = document.createElement("div");
    lineTotal.className = "line-total";

    qtyRow.append(stepper, lineTotal);
    card.appendChild(qtyRow);

    function refreshQty() {
        qtyText.textContent = qty;
        minus.disabled = qty <= 1;
        plus.disabled = stockCount > 0 && qty >= stockCount;
        lineTotal.innerHTML = "Total: <b>" + formatRupees(price * qty) + "</b>";
    }

    minus.addEventListener("click", () => { if (qty > 1) { qty--; refreshQty(); } });
    plus.addEventListener("click", () => { if (qty < stockCount) { qty++; refreshQty(); } });

    // ---- Add to cart
    const button = document.createElement("button");
    button.type = "button";
    button.className = "add-btn";
    button.textContent = "Add to Cart";
    button.disabled = stockCount <= 0;
    if (stockCount <= 0) { minus.disabled = plus.disabled = true; }

    const inCart = document.createElement("div");
    inCart.className = "in-cart";

    function refreshInCart() {
        const line = getCart().find((i) => i.id === id && i.size === selectedSize);
        inCart.innerHTML = line
            ? "✓ " + line.quantity + " × " + selectedSize + " in your cart · <a href='cart.html'>View</a>"
            : "";
    }

    button.addEventListener("click", async () => {
        await addToCart({
            id: id,
            name: p.ProductName,
            price: price,
            image: frontImage,
            size: selectedSize,
            stock: stockCount
        }, qty);
        qty = 1;
        refreshQty();
        refreshInCart();
    });

    const buyNow = document.createElement("button");
    buyNow.type = "button";
    buyNow.className = "add-btn buy-btn";
    buyNow.textContent = "Buy Now →";
    buyNow.disabled = stockCount <= 0;
    buyNow.addEventListener("click", async () => {
        await addToCart({
            id: id, name: p.ProductName, price: price,
            image: frontImage, size: selectedSize, stock: stockCount
        }, qty);
        window.location.href = "cart.html";
    });

    card.appendChild(button);
    card.appendChild(buyNow);
    card.appendChild(inCart);

    refreshQty();
    refreshInCart();
    grid.appendChild(card);
}

function makeImg(src, alt, cls) {
    const img = document.createElement("img");
    img.className = cls;
    img.src = src || PLACEHOLDER_IMAGE;
    img.alt = alt;
    img.loading = "lazy";
    img.onerror = () => { img.onerror = null; img.src = PLACEHOLDER_IMAGE; };
    return img;
}


// ============================================
// ADD PRODUCT TO CART
// ============================================

async function addToCart(product, qty) {

    const cart = getCart();

    // Same product + same size = same cart line
    const existing = cart.find((i) => i.id === product.id && i.size === product.size);

    if (existing) {
        const wanted = Number(existing.quantity) + qty;
        existing.quantity = product.stock > 0 ? Math.min(wanted, product.stock) : wanted;
        existing.stock = product.stock;
        showStatus(product.name + " (" + product.size + ") – quantity now " + existing.quantity + " 🛒", true);
    } else {
        cart.push({
            id: product.id,
            name: product.name,
            price: product.price,
            image: product.image,
            size: product.size,
            stock: product.stock,
            quantity: qty
        });
        showStatus(qty + " × " + product.name + " (" + product.size + ") added 🛒", true);
    }

    saveCartLocal(cart);
    updateCartCount();

    console.log("Cart updated:");
    console.table(cart.map((i) => ({
        Product: i.name, Size: i.size, Qty: i.quantity,
        Price: formatRupees(i.price), Total: formatRupees(i.price * i.quantity)
    })));

    await sendCartToBackend(cart);
}


// ============================================
// CART COUNT
// ============================================

function updateCartCount() {
    const count = getCart().reduce((sum, i) => sum + (Number(i.quantity) || 0), 0);
    document.getElementById("cartCount").textContent = count;
}


// ============================================
// SEND CART TO BACKEND (Cart table, per user)
// ============================================

async function sendCartToBackend(cart) {

    const user = getCurrentUser();

    if (!user || !user.id) {
        console.log("Not logged in – cart kept in the browser only.");
        return;
    }

    const payload = {
        UserId: user.id,
        items: cart.map((item) => ({
            ProductId: item.id,
            ProductName: item.name,
            Price: item.price,
            Quantity: item.quantity,
            Size: item.size || "N/A",
            ImageUrl: item.image || ""
        }))
    };

    try {
        console.log("Sending cart to backend:", payload);

        const response = await fetch(API_URL + "/cart", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
        });

        const result = await response.json().catch(() => ({}));

        if (!response.ok) {
            throw new Error(result.message || "Server returned " + response.status);
        }

        console.log("Backend response:", result);

    } catch (error) {
        console.error("Backend error (cart still saved locally):", error);
    }
}


// ============================================
// START
// ============================================

renderUser();
updateCartCount();
loadProducts();
