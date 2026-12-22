/* De Platenbak: Instellingen voor Tailwind: letters en kleuren uit de CSS-variabelen in css/themas.css. */

tailwind.config = {
    theme: {
        extend: {
            // Letters en kleuren komen uit CSS-variabelen (zie :root hieronder), zodat
            // donkere modus en latere thema's alleen die variabelen hoeven te wisselen.
            fontFamily: {
                sans: ['var(--font-sans)'],
                serif: ['var(--font-serif)'],
                mono: ['var(--font-mono)'],
            },
            colors: {
                paper: 'rgb(var(--c-paper) / <alpha-value>)',
                cardboard: 'rgb(var(--c-cardboard) / <alpha-value>)',
                walnut: 'rgb(var(--c-walnut) / <alpha-value>)',
                ink: 'rgb(var(--c-ink) / <alpha-value>)',
                burnt: {
                    DEFAULT: 'rgb(var(--c-burnt) / <alpha-value>)',
                    hover: 'rgb(var(--c-burnt-hover) / <alpha-value>)'
                },
                wanted: 'rgb(var(--c-wanted) / <alpha-value>)',
                mustard: {
                    DEFAULT: 'rgb(var(--c-mustard) / <alpha-value>)',
                    hover: 'rgb(var(--c-mustard-hover) / <alpha-value>)'
                },
                onmustard: 'rgb(var(--c-onmustard) / <alpha-value>)',
                olive: 'rgb(var(--c-olive) / <alpha-value>)',
                vinyl: 'rgb(var(--c-vinyl) / <alpha-value>)',
                // Vaste lichte tekst op vinyl-zwart: wisselt niet mee met donkere modus
                cream: '#F7F2E7'
            }
        }
    }
}
