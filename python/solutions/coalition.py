def value_at_zero(points, p):
    """f(0) of the polynomial of lowest degree through the points, modulo p (Lagrange)."""
    result = 0
    for x_i, y_i in points:
        numerator, denominator = 1, 1
        for x_j, _ in points:
            if x_j != x_i:
                numerator = numerator * x_j % p
                denominator = denominator * (x_j - x_i) % p
        # Dividing modulo p means multiplying by the inverse, pow(denominator, -1, p).
        result = (result + y_i * numerator * pow(denominator, -1, p)) % p
    return result


def recover(oracle) -> int:
    info = oracle.info()
    p = int(info["prime"])
    victim = info["victim"]

    # The coalition: three hospitals that are not the victim. Three is the threshold.
    others = [h for h in range(1, info["hospitals"] + 1) if h != victim]
    coalition = others[:info["threshold"]]

    points = []
    for h in coalition:
        view = oracle.recruit(h)
        # Hospital h received the value of the victim's polynomial at x = h.
        share = int(view["received"][victim - 1])
        points.append((h, share))

    # Three points fix a polynomial of degree at most 2. Its value at x = 0 is the count.
    return value_at_zero(points, p)
