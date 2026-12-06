"""
Conversión centavos <-> pesos sin error de punto flotante.
Pey cobra en pesos con decimales. PayFlow guarda centavos enteros.
La ida y la vuelta pasan por un texto con dos decimales.
"""


def centavos_a_pesos(centavos: int) -> float:
    pesos = centavos // 100
    resto = abs(centavos % 100)
    return float(f"{pesos}.{str(resto).zfill(2)}")


def pesos_a_centavos(pesos: float) -> int:
    texto = f"{pesos:.2f}".replace(".", "").replace("-", "")
    return int(texto) * (-1 if pesos < 0 else 1)
