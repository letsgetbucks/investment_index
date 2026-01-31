// -----------------------------------------------------------------------------
// API Module: Handles data fetching from external sources.
// -----------------------------------------------------------------------------
const api = {
    /**
     * Fetches historical k-line (candlestick) data from Binance.
     * Throws an error if the fetch fails, which should be caught by the caller.
     * @param {string} symbol The trading symbol (e.g., 'BTCUSDT').
     * @param {string} interval The chart interval (e.g., '1h').
     * @param {number} limit The number of data points to retrieve.
     * @returns {Promise<Array>} A promise that resolves to an array of k-line data.
     */
    async fetchKlineData(symbol, interval = '1h', limit = 100) {
        if (symbol === 'QQQ' || symbol === 'TSLA') {
            return this.generateMockStockData(limit);
        }

        const url = `https://api.binance.com/api/v3/klines?symbol=${symbol}&interval=${interval}&limit=${limit}`;
        const response = await fetch(url);
        if (!response.ok) {
            throw new Error(`Network Error: Failed to fetch data from Binance API (${response.status})`);
        }
        const data = await response.json();
        return data.map(d => ({
            time: d[0] / 1000,
            open: parseFloat(d[1]),
            high: parseFloat(d[2]),
            low: parseFloat(d[3]),
            close: parseFloat(d[4]),
        }));
    },

    /**
     * Generates mock data for stocks.
     * @param {number} limit The number of data points to generate.
     * @returns {Array} An array of mock candlestick data.
     */
    generateMockStockData(limit) {
        console.warn("Using mock data for stock symbols.");
        const mockData = [];
        let lastClose = 200 + Math.random() * 200;
        const now = new Date();
        
        for (let i = 0; i < limit; i++) {
            const date = new Date(now.getTime() - (limit - i) * 60 * 60 * 1000);
            const open = lastClose * (1 + (Math.random() - 0.5) * 0.02);
            const high = Math.max(open, lastClose) * (1 + Math.random() * 0.01);
            const low = Math.min(open, lastClose) * (1 - Math.random() * 0.01);
            const close = (open + high + low) / 3 * (1 + (Math.random() - 0.5) * 0.015);
            
            mockData.push({ time: date.getTime() / 1000, open, high, low, close });
            lastClose = close;
        }
        return mockData;
    }
};

// -----------------------------------------------------------------------------
// Technical Analysis Module: Calculates indicators like SMA and RSI.
// -----------------------------------------------------------------------------
const ta = {
    calculateSMA(data, period) {
        const sma = [];
        for (let i = 0; i < data.length; i++) {
            if (i >= period - 1) {
                const sum = data.slice(i - period + 1, i + 1).reduce((acc, val) => acc + val.value, 0);
                sma.push({ time: data[i].time, value: sum / period });
            }
        }
        return sma;
    },

    calculateRSI(data, period = 14) {
        if (data.length <= period) return null;
        let gains = 0;
        let losses = 0;

        for (let i = 1; i <= period; i++) {
            const diff = data[i].close - data[i-1].close;
            if (diff > 0) gains += diff;
            else losses -= diff;
        }

        let avgGain = gains / period;
        let avgLoss = losses / period;

        for (let i = period + 1; i < data.length; i++) {
            const diff = data[i].close - data[i-1].close;
            avgGain = (avgGain * (period - 1) + (diff > 0 ? diff : 0)) / period;
            avgLoss = (avgLoss * (period - 1) + (diff < 0 ? -diff : 0)) / period;
        }
        
        if (avgLoss === 0) return 100;
        const rs = avgGain / avgLoss;
        return 100 - (100 / (1 + rs));
    },
};

// -----------------------------------------------------------------------------
// Charting Module: Manages the lightweight-chart instance.
// -----------------------------------------------------------------------------
class ChartManager {
    constructor(containerId) {
        const container = document.getElementById(containerId);
        this.chart = LightweightCharts.createChart(container, {
            width: container.clientWidth,
            height: container.clientHeight,
            layout: { backgroundColor: '#0D1117', textColor: '#C9D1D9' },
            grid: { vertLines: { color: '#30363D' }, horzLines: { color: '#30363D' } },
            crosshair: { mode: LightweightCharts.CrosshairMode.Normal },
            timeScale: { borderColor: '#30363D' },
        });
        this.series = {};
    }

    _getOrCreateSeries(name, type, options) {
        if (!this.series[name]) {
            this.series[name] = type === 'line' 
                ? this.chart.addLineSeries(options)
                : this.chart.addCandlestickSeries(options);
        }
        return this.series[name];
    }
    
    applyData(candleData, sma20Data, sma50Data) {
        const candleSeries = this._getOrCreateSeries('candles', 'candlestick', {
            upColor: '#2ECC71', downColor: '#E74C3C', borderDownColor: '#E74C3C',
            borderUpColor: '#2ECC71', wickDownColor: '#E74C3C', wickUpColor: '#2ECC71',
        });
        const sma20Series = this._getOrCreateSeries('sma20', 'line', { color: '#3498DB', lineWidth: 2 });
        const sma50Series = this._getOrCreateSeries('sma50', 'line', { color: '#F1C40F', lineWidth: 2 });
        
        candleSeries.setData(candleData);
        sma20Series.setData(sma20Data);
        sma50Series.setData(sma50Data);
        this.chart.timeScale().fitContent();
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
            notificationArea: document.getElementById('notification-area'),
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
        this.updateDashboard(); // Initial load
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

        window.addEventListener('resize', () => {
             this.chartManager.resize(
                this.dom.chartContainer.clientWidth,
                this.dom.chartContainer.clientHeight
            );
        });
    }
    
    setLoadingState(isLoading) {
        if (isLoading) {
            this.dom.notificationArea.textContent = '';
            this.dom.assetPrice.textContent = 'Loading...';
            this.dom.rsiValue.textContent = 'Loading...';
            this.setSignal('Loading...', 'neutral');
            this.dom.assetPrice.classList.remove('price-up', 'price-down');
        }
    }
    
    handleError(error) {
        console.error(error);
        this.dom.notificationArea.textContent = error.message;
        this.dom.notificationArea.style.color = 'var(--red-color)';
        this.dom.assetPrice.textContent = '--';
        this.dom.rsiValue.textContent = '--';
        this.setSignal('Error', 'sell');
    }

    async updateDashboard() {
        this.setLoadingState(true);
        try {
            // 1. Fetch data first
            const data = await api.fetchKlineData(this.currentSymbol, '1h', 100);
            if (!data || data.length === 0) {
                throw new Error("No data received from API.");
            }

            // 2. Perform calculations
            const closingPrices = data.map(d => ({ time: d.time, value: d.close }));
            const sma20 = ta.calculateSMA(closingPrices, 20);
            const sma50 = ta.calculateSMA(closingPrices, 50);
            const rsi = ta.calculateRSI(data, 14);

            // 3. Update UI and chart with new data
            this.chartManager.applyData(data, sma20, sma50);
            this.updateInfoCards(data, rsi);
            this.updateSignal(data, sma20, sma50, rsi);

        } catch (error) {
            this.handleError(error);
        }
        // No 'finally' block needed as loading state is cleared by successful update or error handling
    }

    updateInfoCards(data, rsi) {
        const lastCandle = data[data.length - 1];
        const previousCandle = data[data.length - 2];
        const price = lastCandle.close;

        const displayName = this.currentSymbol.includes('USDT') 
            ? this.currentSymbol.replace('USDT', '/USDT') 
            : this.currentSymbol;
        
        this.dom.assetTitle.textContent = displayName;
        this.dom.assetPrice.textContent = `$${price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
        
        this.dom.assetPrice.classList.remove('price-up', 'price-down');
        if (price >= previousCandle.close) {
            this.dom.assetPrice.classList.add('price-up');
        } else {
            this.dom.assetPrice.classList.add('price-down');
        }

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

        let signalText = 'Neutral';
        let signalClass = 'neutral';

        if (rsi > 70 && lastSma20 < lastSma50) {
            signalText = 'Strong Sell';
            signalClass = 'strong-sell';
        } else if (rsi < 30 && lastSma20 > lastSma50) {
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

document.addEventListener('DOMContentLoaded', () => {
    new DashboardApp();
});