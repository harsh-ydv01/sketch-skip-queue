document.addEventListener("DOMContentLoaded", () => {
    const itemsList = document.getElementById("items");
    const layout = document.getElementById("layout");
    const emptyState = document.getElementById("empty");
    const titleCount = document.getElementById("titleCount");
    const cartDot = document.getElementById("cartDot");

    const itemTotalLabel = document.getElementById("itemTotalLabel");
    const itemTotalEl = document.getElementById("itemTotal");
    const packFeeEl = document.getElementById("packFee");
    const subsidyEl = document.getElementById("subsidy");
    const billTotalEl = document.getElementById("billTotal");
    const payTotalEl = document.getElementById("payTotal");
    const payBtnText = document.getElementById("payBtnText");
    const payBtn = document.getElementById("payBtn");
    const toast = document.getElementById("toast");

    const PACKAGING_FEE_PER_ITEM = 5;
    const SUBSIDY_RATE = 0.05;

    let cart = JSON.parse(localStorage.getItem("quickbite_cart")) || [];

    if (cart.length === 0) {
        cart = [
            { id: "veg-momos", name: "Steamed Veg Momos (6 pcs)", price: 65, qty: 2, image: "images/veg-momos.jpg", type: "veg", desc: "Steamed vegetable momos with spicy red chutney." },
            { id: "paneer-tikka-roll", name: "Paneer Tikka Roll", price: 80, qty: 1, image: "images/paneer-tikka-roll.jpg", type: "veg", desc: "Tandoori paneer wrapped in a flaky paratha." },
            { id: "idli-sambar", name: "South Indian Idli Sambar (2 pcs)", price: 45, qty: 1, image: "images/idli-sambar.jpg", type: "veg", desc: "Steamed idlis served with hot sambar and coconut chutney." }
        ];
    }

    renderCart();

    function renderCart() {
        if (cart.length === 0) {
            layout.hidden = true;
            emptyState.hidden = false;
            titleCount.textContent = "(0 Items)";
            if (cartDot) cartDot.hidden = true;
            return;
        }

        layout.hidden = false;
        emptyState.hidden = true;
        if (cartDot) cartDot.hidden = false;

        let totalItems = 0;
        let subtotal = 0;

        itemsList.innerHTML = "";

        cart.forEach((item, index) => {
            totalItems += item.qty;
            subtotal += item.price * item.qty;

            const isNonVeg = item.type === "nonveg" ? "nonveg" : "";

            const li = document.createElement("li");
            li.className = "cart-item";
            li.innerHTML = `
                <div class="ci-photo">
                    <img src="${item.image || 'images/veg-momos.jpg'}" alt="${item.name}" onerror="this.classList.add('img-missing')">
                </div>
                <div class="ci-main">
                    <div class="ci-meta ${isNonVeg}">
                        <i></i> ${item.type === "nonveg" ? "Non-Veg" : "Veg"}
                    </div>
                    <h3>${item.name}</h3>
                    <p class="ci-desc">${item.desc || ""}</p>
                    <p class="ci-unit">₹${item.price}</p>
                </div>
                <div class="ci-side">
                    <span class="ci-price">₹${item.price * item.qty}</span>
                    <div class="ci-actions">
                        <div class="qty">
                            <button type="button" class="minus" data-index="${index}" aria-label="Decrease quantity">-</button>
                            <span>${item.qty}</span>
                            <button type="button" class="plus" data-index="${index}" aria-label="Increase quantity">+</button>
                        </div>
                        <button type="button" class="trash" data-index="${index}" aria-label="Remove item">
                            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M10 11v6M14 11v6"/></svg>
                        </button>
                    </div>
                </div>
            `;
            itemsList.appendChild(li);
        });

        updateTotals(totalItems, subtotal);
        bindCartEvents();
    }

    function updateTotals(totalQty, subtotal) {
        titleCount.textContent = `(${totalQty} Item${totalQty > 1 ? 's' : ''})`;
        itemTotalLabel.textContent = `Item Total (${totalQty} item${totalQty > 1 ? 's' : ''})`;

        const packagingFee = totalQty * PACKAGING_FEE_PER_ITEM;
        const subsidyAmount = Math.floor(subtotal * SUBSIDY_RATE);
        const finalTotal = (subtotal + packagingFee) - subsidyAmount;

        itemTotalEl.textContent = `₹${subtotal}`;
        packFeeEl.textContent = `₹${packagingFee}`;
        subsidyEl.textContent = `-₹${subsidyAmount}`;

        billTotalEl.textContent = `₹${finalTotal}`;
        payTotalEl.textContent = `₹${finalTotal}`;
        payBtnText.textContent = `Proceed to Pay ₹${finalTotal}`;

        localStorage.setItem("quickbite_cart", JSON.stringify(cart));
        localStorage.setItem("quickbite_final_total", finalTotal);
    }

    function bindCartEvents() {
        document.querySelectorAll(".minus").forEach(btn => {
            btn.addEventListener("click", (e) => {
                const index = e.target.getAttribute("data-index");
                if (cart[index].qty > 1) {
                    cart[index].qty--;
                    renderCart();
                } else {
                    removeItem(index);
                }
            });
        });

        document.querySelectorAll(".plus").forEach(btn => {
            btn.addEventListener("click", (e) => {
                const index = e.target.getAttribute("data-index");
                if (cart[index].qty < 10) {
                    cart[index].qty++;
                    renderCart();
                } else {
                    showToast("Maximum quantity reached for this item");
                }
            });
        });

        document.querySelectorAll(".trash").forEach(btn => {
            btn.addEventListener("click", (e) => {
                const index = e.currentTarget.getAttribute("data-index");
                removeItem(index);
            });
        });
    }

    function removeItem(index) {
        const removedItemName = cart[index].name;
        cart.splice(index, 1);
        localStorage.setItem("quickbite_cart", JSON.stringify(cart));
        renderCart();
        showToast(`${removedItemName} removed from cart`);
    }

    if (payBtn) {
        payBtn.addEventListener("click", (e) => {
            e.preventDefault();
            const cookingNotes = document.getElementById("notes").value;
            const noCutlery = document.getElementById("cutlery").checked;

            localStorage.setItem("quickbite_notes", cookingNotes);
            localStorage.setItem("quickbite_no_cutlery", noCutlery);

            payBtn.style.pointerEvents = "none";
            payBtn.style.opacity = "0.8";
            payBtnText.textContent = "Redirecting to Payment Portal...";

            setTimeout(() => {
                window.location.href = "PaymentPortal.html";
            }, 300);
        });
    }

    let toastTimeout;
    function showToast(message) {
        toast.textContent = message;
        toast.hidden = false;
        clearTimeout(toastTimeout);
        toastTimeout = setTimeout(() => {
            toast.hidden = true;
        }, 3000);
    }
});
