// -----------------------------------------------------------------------------
// API Module: Handles data fetching from external sources.
// -----------------------------------------------------------------------------
const api = {
    /**
     * Fetches historical k-line (candlestick) data from Binance.
     * @param {string} symbol The trading symbol (e.g., 'BTCUSDT').
     * @param {string} interval The chart interval (e.g., '1h').
     * @param {number} limit The number of data points to retrieve.
     * @returns {Promise<Array>} A promise that resolves to an array of k-line data.
     */
    async fetchKlineData(symbol, interval = '1h', limit = 100) {
        // Note: For stocks (QQQ, TSLA), we'd need a different API (e.g., Alpha Vantage, IEX Cloud).
        // For this example, we'll return mock data for non-crypto symbols.
        if (symbol === 'QQQ' || symbol === 'TSLA') {
            return this.generateMockStockData(limit);
        }

        const url = `https://api.binance.com/api/v3/klines?symbol=${symbol}&interval=${interval}&limit=${limit}`;
        try {
            const response = await fetch(url);
            if (!response.ok) {
                throw new Error(`Binance API error: ${response.statusText}`);
            }
            const data = await response.json();
            // Format: [openTime, open, high, low, close, volume, ...]
            return data.map(d => ({
                time: d[0] / 1000, // Convert to seconds for lightweight-charts
                open: parseFloat(d[1]),
                high: parseFloat(d[2]),
                low: parseFloat(d[3]),
                close: parseFloat(d[4]),
            }));
        } catch (error) {
            console.error(`Failed to fetch k-line data for ${symbol}:`, error);
            // On failure, return some mock data to prevent crashing
            return this.generateMockStockData(limit);
        }
    },

    /**
     * Generates mock data for stocks to demonstrate functionality without a real stock API.
     * @param {number} limit - The number of data points to generate.
     * @returns {Array} An array of mock candlestick data.
     */
    generateMockStockData(limit) {
        console.warn("Using mock data for stock symbols.");
        const mockData = [];
        let lastClose = 200 + Math.random() * 200;
        const now = new Date();
        
        for (let i = 0; i < limit; i++) {
            const date = new Date(now.getTime() - (limit - i) * 60 * 60 * 1000); // Hourly data
            const open = lastClose * (1 + (Math.random() - 0.5) * 0.02);
            const high = Math.max(open, lastClose) * (1 + Math.random() * 0.01);
            const low = Math.min(open, lastClose) * (1 - Math.random() * 0.01);
            const close = (open + high + low) / 3 * (1 + (Math.random() - 0.5) * 0.015);
            
            mockData.push({
                time: date.getTime() / 1000,
                open,
                high,
                low,
                close,
            });
            lastClose = close;
        }
        return mockData;
    }
};

// -----------------------------------------------------------------------------
// Technical Analysis Module: Calculates indicators like SMA and RSI.
// -----------------------------------------------------------------------------
const ta = {
    /**
     * Calculates Simple Moving Average (SMA).
     * @param {Array} data Array of numbers (e.g., closing prices).
     * @param {number} period The SMA period.
     * @returns {Array} An array of SMA values.
     */
    calculateSMA(data, period) {
        const sma = [];
        for (let i = period - 1; i < data.length; i++) {
            const sum = data.slice(i - period + 1, i + 1).reduce((acc, val) => acc + val, 0);
            sma.push({ time: data[i].time, value: sum / period });
        }
        return sma;
    },

    /**
     * Calculates Relative Strength Index (RSI).
     * @param {Array} data Array of objects with a 'close' property.
     * @param {number} period The RSI period, typically 14.
     * @returns {number | null} The latest RSI value.
     */
    calculateRSI(data, period = 14) {
        if (data.length <= period) return null;

        let gains = 0;
        let losses = 0;

        // First calculation
        for (let i = 1; i <= period; i++) {
            const diff = data[i].close - data[i-1].close;
            if (diff > 0) {
                gains += diff;
            } else {
                losses -= diff; // losses are positive
            }
        }

        let avgGain = gains / period;
        let avgLoss = losses / period;

        // Subsequent calculations
        for (let i = period + 1; i < data.length; i++) {
            const diff = data[i].close - data[i-1].close;
            let currentGain = 0;
            let currentLoss = 0;

            if (diff > 0) {
                currentGain = diff;
            } else {
                currentLoss = -diff;
            }
            avgGain = (avgGain * (period - 1) + currentGain) / period;
            avgLoss = (avgLoss * (period - 1) + currentLoss) / period;
        }
        
        if (avgLoss === 0) return 100;

        const rs = avgGain / avgLoss;
        const rsi = 100 - (100 / (1 + rs));
        
        return rsi;
    },
};

// -----------------------------------------------------------------------------
// Charting Module: Manages the lightweight-chart instance.
// -----------------------------------------------------------------------------
class ChartManager {
    constructor(containerId) {
        this.chart = LightweightCharts.createChart(document.getElementById(containerId), {
            width: document.getElementById(containerId).clientWidth,
            height: document.getElementById(containerId).clientHeight,
            layout: {
                backgroundColor: '#0D1117',
                textColor: '#C9D1D9',
            },
            grid: {
                vertLines: { color: '#30363D' },
                horzLines: { color: '#30363D' },
            },
            crosshair: { mode: LightweightCharts.CrosshairMode.Normal },
            timeScale: {
                borderColor: '#30363D',
            },
        });
        this.candlestickSeries = null;
        this.sma20Series = null;
        this.sma50Series = null;
    }

    applyData(data, sma20, sma50) {
        if (!this.candlestickSeries) {
            this.candlestickSeries = this.chart.addCandlestickSeries({
                upColor: '#2ECC71',
                downColor: '#E74C3C',
                borderDownColor: '#E74C3C',
                borderUpColor: '#2ECC71',
                wickDownColor: '#E74C3C',
                wickUpColor: '#2ECC71',
            });
            this.sma20Series = this.chart.addLineSeries({ color: '#3498DB', lineWidth: 2 });
            this.sma50Series = this.chart.addLineSeries({ color: '#F1C40F', lineWidth: 2 });
        }
        this.candlestickSeries.setData(data);
        this.sma20Series.setData(sma20);
        this.sma50Series.setData(sma50);
        this.chart.timeScale().fitContent();
    }
    
    updateLastCandle(candle) {
        if (this.candlestickSeries) {
            this.candlestickSeries.update(candle);
        }
    }

    resize(width, height) {
        this.chart.resize(width, height);
    }
}

// -----------------------------------------------------------------------------
// Main Application Logic
// -----------------------------------------------------------------------------
class DashboardApp {
    constructor() {
        this.currentSymbol = 'BTCUSDT';
        this.chartManager = new ChartManager('chart-container');
        this.dom = {
            assetTitle: document.getElementById('asset-title'),
            assetPrice: document.getElementById('asset-price'),
            rsiValue: document.getElementById('rsi-value'),
            signalBadge: document.getElementById('signal-badge'),
            assetButtons: document.querySelectorAll('.asset-btn'),
            chartContainer: document.getElementById('chart-container'),
        };
        this.init();
    }

    init() {
        this.addEventListeners();
        this.updateDashboard();
        // Set up a regular interval to refresh data (e.g., every minute)
        setInterval(() => this.updateDashboard(false), 60 * 1000);
    }

    addEventListeners() {
        this.dom.assetButtons.forEach(button => {
            button.addEventListener('click', (e) => {
                this.currentSymbol = e.target.dataset.symbol;
                this.dom.assetButtons.forEach(btn => btn.classList.remove('active'));
                e.target.classList.add('active');
                this.updateDashboard();
            });
        });

        // Handle window resize to keep the chart responsive
        window.addEventListener('resize', () => {
             this.chartManager.resize(
                this.dom.chartContainer.clientWidth,
                this.dom.chartContainer.clientHeight
            );
        });
    }

    async updateDashboard(isNewSymbol = true) {
        const data = await api.fetchKlineData(this.currentSymbol);
        if (!data || data.length === 0) return;

        const closingPrices = data.map(d => ({ time: d.time, value: d.close }));
        
        // Calculate indicators
        const sma20 = ta.calculateSMA(closingPrices, 20);
        const sma50 = ta.calculateSMA(closingPrices, 50);
        const rsi = ta.calculateRSI(data, 14);

        // Update the chart
        if (isNewSymbol) {
            this.chartManager.applyData(data, sma20, sma50);
        } else {
             this.chartManager.updateLastCandle(data[data.length - 1]);
        }

        // Update UI elements
        this.updateInfoCards(data, rsi);
        this.updateSignal(data, sma20, sma50, rsi);
    }

    updateInfoCards(data, rsi) {
        const lastCandle = data[data.length - 1];
        const previousCandle = data[data.length - 2];
        const price = lastCandle.close;

        this.dom.assetTitle.textContent = this.currentSymbol.includes('USDT') ? this.currentSymbol.replace('USDT', '/USDT') : this.currentSymbol;
        this.dom.assetPrice.textContent = `$${price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
        
        // Update price color based on change
        this.dom.assetPrice.classList.toggle('price-up', price >= previousCandle.close);
        this.dom.assetPrice.classList.toggle('price-down', price < previousCandle.close);

        this.dom.rsiValue.textContent = rsi ? rsi.toFixed(2) : '--';
    }

    updateSignal(data, sma20, sma50, rsi) {
        if (!rsi || sma20.length === 0 || sma50.length === 0) {
            this.setSignal('Neutral', 'neutral');
            return;
        }

        const currentPrice = data[data.length - 1].close;
        const lastSma20 = sma20[sma20.length - 1].value;
        const lastSma50 = sma50[sma50.length - 1].value;

        const isGoldenCross = lastSma20 > lastSma50;
        const isDeathCross = lastSma20 < lastSma50;

        let signalText = 'Neutral';
        let signalClass = 'neutral';

        if (rsi > 70 && isDeathCross) {
            signalText = 'Strong Sell';
            signalClass = 'strong-sell';
        } else if (rsi < 30 && isGoldenCross) {
            signalText = 'Strong Buy';
            signalClass = 'strong-buy';
        } else if (currentPrice < lastSma20 && rsi > 55) {
            signalText = 'Sell';
            signalClass = 'sell';
        } else if (currentPrice > lastSma20 && rsi < 45) {
            signalText = 'Buy';
            signalClass = 'buy';
        }
        
        this.setSignal(signalText, signalClass);
    }

    setSignal(text, className) {
        this.dom.signalBadge.textContent = text;
        this.dom.signalBadge.className = `badge ${className}`;
    }
}

// Instantiate the app once the DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    new DashboardApp();
});
