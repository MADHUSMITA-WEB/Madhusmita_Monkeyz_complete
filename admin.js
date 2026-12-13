// Monkeyz Admin Panel – admin/admin.js (loaded by admin/index.html)

// Uses the admin routes already in Backend/server.js:
//   POST   /api/admin/login          { password }        -> { token }
//   GET    /api/admin/check
//   GET    /api/store                                    -> [rows]
//   POST   /api/admin/products       FormData: ProductName, Price, Quantity, Size, image
//   PUT    /api/admin/products/:id   FormData (image optional)
//   DELETE /api/admin/products/:id

const TOKEN_KEY = "monkeyzAdminToken";

// Console logging for admin data (never logs the password or token)
function log(label, data) {
    console.log("%c[ADMIN] " + label, "color:#ff9800;font-weight:bold", data ?? "");
}
const MAX_PHOTO = 5 * 1024 * 1024;

const $ = (id) => document.getElementById(id);
const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });

let products = [];
let editingId = null;     // StoreId being edited, or null when adding
let photoFile = null;
let currentImageUrl = null;   // photo already saved for the T-shirt being edited

// ---------------------------------------------
// AUTH
// ---------------------------------------------

function getToken() { return sessionStorage.getItem(TOKEN_KEY); }

function showLogin() {
    sessionStorage.removeItem(TOKEN_KEY);
    $("loginView").style.display = "block";
    $("adminView").style.display = "none";
    $("logoutBtn").style.display = "none";
}

function showAdmin() {
    $("loginView").style.display = "none";
    $("adminView").style.display = "block";
    $("logoutBtn").style.display = "inline-block";
    loadProducts();
}

async function api(url, options = {}) {
    const headers = { ...(options.headers || {}) };
    if (getToken()) headers.Authorization = "Bearer " + getToken();

    const res = await fetch(url, { ...options, headers });
    const data = await res.json().catch(() => ({}));

    if (res.status === 401 && url !== "/api/admin/login") {
        showLogin();
        throw new Error("Session expired – please login again");
    }
    if (!res.ok || data.success === false) {
        throw new Error(data.message || "Server error " + res.status);
    }
    return data;
}

$("loginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    setMsg("loginMsg", "");
    $("loginBtn").disabled = true;
    try {
        const data = await api("/api/admin/login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ password: $("password").value })
        });
        sessionStorage.setItem(TOKEN_KEY, data.token);
        $("password").value = "";
        log("Login successful");
        showAdmin();
    } catch (err) {
        setMsg("loginMsg", err.message, "err");
        log("Login failed:", err.message);
    } finally {
        $("loginBtn").disabled = false;
    }
});

$("logoutBtn").addEventListener("click", () => { log("Logged out"); showLogin(); });

// ---------------------------------------------
// PHOTO PICKER
// ---------------------------------------------

const photoBox = $("photoBox");

photoBox.addEventListener("click", () => $("photo").click());
photoBox.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") $("photo").click(); });
photoBox.addEventListener("dragover", (e) => { e.preventDefault(); photoBox.classList.add("over"); });
photoBox.addEventListener("dragleave", () => photoBox.classList.remove("over"));
photoBox.addEventListener("drop", (e) => {
    e.preventDefault();
    photoBox.classList.remove("over");
    if (e.dataTransfer.files[0]) pickPhoto(e.dataTransfer.files[0]);
});
$("photo").addEventListener("change", (e) => { if (e.target.files[0]) pickPhoto(e.target.files[0]); });

function pickPhoto(file) {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
        return setMsg("formMsg", "Only JPG, PNG or WEBP images are allowed", "err");
    }
    if (file.size > MAX_PHOTO) {
        return setMsg("formMsg", "Image must be under 5 MB", "err");
    }
    photoFile = file;
    showPhotoPreview(URL.createObjectURL(file), file.name + " – click to change");
    setMsg("formMsg", "");
}

function showPhotoPreview(src, caption, removable = true) {
    $("photoText").innerHTML = "";
    const img = document.createElement("img");
    img.src = src;
    const small = document.createElement("small");
    small.textContent = caption;
    $("photoText").append(img, small);

    if (removable) {
        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "remove-photo";
        remove.textContent = "✕ Remove photo";
        remove.addEventListener("click", (e) => {
            e.stopPropagation();          // don't open the file picker
            removePhoto();
        });
        $("photoText").appendChild(document.createElement("br"));
        $("photoText").appendChild(remove);
    }
}

// Clears the newly chosen photo. When editing, goes back to the saved photo.
function removePhoto() {
    photoFile = null;
    $("photo").value = "";
    if (editingId && currentImageUrl) {
        showPhotoPreview(currentImageUrl, "Current photo – click to replace (optional)", false);
    } else {
        $("photoText").textContent = "Click or drag a photo here";
    }
    log("Photo removed");
}

// ---------------------------------------------
// ADD / EDIT
// ---------------------------------------------

function resetForm() {
    editingId = null;
    photoFile = null;
    currentImageUrl = null;
    $("productForm").reset();
    $("photo").value = "";
    $("photoText").textContent = "Click or drag a photo here";
    $("formTitle").textContent = "Add T-Shirt";
    $("saveBtn").textContent = "Add T-Shirt";
    $("cancelBtn").style.display = "none";
    document.querySelectorAll("tr.editing").forEach((r) => r.classList.remove("editing"));
}

$("cancelBtn").addEventListener("click", () => { resetForm(); setMsg("formMsg", ""); });

function startEdit(p) {
    resetForm();
    log("Editing T-shirt", p);
    editingId = p.StoreId;
    $("name").value = p.ProductName;
    $("price").value = Number(p.Price);
    $("stock").value = Number(p.Quantity) || 0;

    const sizes = String(p.Size || "").split(",").map((s) => s.trim().toUpperCase());
    document.querySelectorAll("#sizes input").forEach((c) => { c.checked = sizes.includes(c.value); });

    currentImageUrl = p.ImageUrl || null;
    if (p.ImageUrl) showPhotoPreview(p.ImageUrl, "Current photo – click to replace (optional)", false);

    $("formTitle").textContent = "Edit T-Shirt";
    $("saveBtn").textContent = "Save Changes";
    $("cancelBtn").style.display = "inline-block";
    setMsg("formMsg", "");

    const row = document.querySelector('tr[data-id="' + p.StoreId + '"]');
    if (row) row.classList.add("editing");
    window.scrollTo({ top: 0, behavior: "smooth" });
}

$("productForm").addEventListener("submit", async (e) => {
    e.preventDefault();

    const name = $("name").value.trim();
    const price = Number($("price").value);
    const stock = Math.max(0, parseInt($("stock").value, 10) || 0);
    const sizes = [...document.querySelectorAll("#sizes input:checked")].map((c) => c.value);

    if (!name) return setMsg("formMsg", "Enter the product name", "err");
    if (!(price > 0)) return setMsg("formMsg", "Enter a price above 0", "err");
    if (!sizes.length) return setMsg("formMsg", "Pick at least one size", "err");
    if (!editingId && !photoFile) return setMsg("formMsg", "Choose a T-shirt photo", "err");

    const form = new FormData();
    form.append("ProductName", name);
    form.append("Price", price);
    form.append("Quantity", stock);
    form.append("Size", sizes.join(","));
    if (photoFile) form.append("image", photoFile);

    log(editingId ? "Updating T-shirt " + editingId : "Adding T-shirt", {
        ProductName: name, Price: price, Quantity: stock, Size: sizes.join(","),
        image: photoFile ? photoFile.name + " (" + Math.round(photoFile.size / 1024) + " KB)" : "(unchanged)"
    });

    $("saveBtn").disabled = true;
    setMsg("formMsg", "Saving...");

    try {
        if (editingId) {
            const result = await api("/api/admin/products/" + editingId, { method: "PUT", body: form });
            log("Server response (update):", result);
            setMsg("formMsg", "✓ \"" + name + "\" updated", "ok");
        } else {
            const result = await api("/api/admin/products", { method: "POST", body: form });
            log("Server response (add):", result);
            setMsg("formMsg", "✓ \"" + name + "\" added to the store", "ok");
        }
        resetForm();
        loadProducts();
    } catch (err) {
        setMsg("formMsg", err.message, "err");
        log("Save failed:", err.message);
    } finally {
        $("saveBtn").disabled = false;
    }
});

// ---------------------------------------------
// LIST
// ---------------------------------------------

$("refreshBtn").addEventListener("click", loadProducts);

async function loadProducts() {
    const body = $("productRows");
    try {
        const res = await fetch("/api/store");
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || "Could not load products");
        products = Array.isArray(data) ? data : [];
        log("Products loaded: " + products.length);
        console.table(products.map((p) => ({
            StoreId: p.StoreId, Name: p.ProductName, Price: Number(p.Price),
            Stock: p.Quantity, Sizes: p.Size, Image: p.ImageUrl
        })));
    } catch (err) {
        log("Could not load products:", err.message);
        body.innerHTML = "";
        const tr = body.insertRow();
        const td = tr.insertCell();
        td.colSpan = 7;
        td.textContent = err.message;
        return;
    }

    $("statProducts").textContent = products.length;
    $("statStock").textContent = products.reduce((s, p) => s + (Number(p.Quantity) || 0), 0);
    $("statOut").textContent = products.filter((p) => !(Number(p.Quantity) > 0)).length;

    body.innerHTML = "";

    if (!products.length) {
        const td = body.insertRow().insertCell();
        td.colSpan = 7;
        td.textContent = "No T-shirts yet – add your first one above.";
        return;
    }

    products.forEach((p) => {
        const tr = body.insertRow();
        tr.dataset.id = p.StoreId;
        if (p.StoreId === editingId) tr.classList.add("editing");

        const img = document.createElement("img");
        img.src = p.ImageUrl || "";
        img.alt = p.ProductName;
        img.loading = "lazy";
        tr.insertCell().appendChild(img);

        const nameCell = tr.insertCell();
        nameCell.className = "name";
        nameCell.textContent = p.ProductName;

        tr.insertCell().textContent = inr.format(Number(p.Price) || 0);

        const stockCell = tr.insertCell();
        const qty = Number(p.Quantity) || 0;
        stockCell.textContent = qty > 0 ? qty : "Out of stock";
        if (!qty) stockCell.className = "out";

        tr.insertCell().textContent = p.Size || "-";

        const editBtn = document.createElement("button");
        editBtn.className = "edit";
        editBtn.textContent = "Edit";
        editBtn.onclick = () => startEdit(p);
        tr.insertCell().appendChild(editBtn);

        const delBtn = document.createElement("button");
        delBtn.className = "delete";
        delBtn.textContent = "Delete";
        delBtn.onclick = () => deleteProduct(p);
        tr.insertCell().appendChild(delBtn);
    });
}

async function deleteProduct(p) {
    if (!confirm("Delete \"" + p.ProductName + "\" from the store?\nThis cannot be undone.")) return;
    try {
        const result = await api("/api/admin/products/" + p.StoreId, { method: "DELETE" });
        log("Deleted T-shirt " + p.StoreId + " (" + p.ProductName + ")", result);
        if (editingId === p.StoreId) resetForm();
        loadProducts();
    } catch (err) {
        alert(err.message);
    }
}

function setMsg(id, text, type) {
    $(id).textContent = text;
    $(id).className = "msg" + (type ? " " + type : "");
}

// ---------------------------------------------
// START: reuse a saved login if it is still valid
// ---------------------------------------------

(async function start() {
    if (!getToken()) return showLogin();
    try {
        await api("/api/admin/check");
        showAdmin();
    } catch (err) {
        showLogin();
    }
})();
