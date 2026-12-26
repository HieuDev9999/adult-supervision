export function price(item, user) {
    const base = item.price * item.qty;
    if (user.member) {
        return base * 0.9;
    }
    return base;
}
