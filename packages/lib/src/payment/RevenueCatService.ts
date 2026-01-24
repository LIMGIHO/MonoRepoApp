import Purchases, { LOG_LEVEL, PurchasesPackage, CustomerInfo, PurchasesOffering } from 'react-native-purchases';
import { Platform } from 'react-native';

export class RevenueCatService {
    private static instance: RevenueCatService;
    private isInitialized = false;

    private constructor() { }

    public static getInstance(): RevenueCatService {
        if (!RevenueCatService.instance) {
            RevenueCatService.instance = new RevenueCatService();
        }
        return RevenueCatService.instance;
    }

    /**
     * RevenueCat 초기화
     * @param apiKey 플랫폼별 API Key (Android/iOS)
     * @param appUserId 사용자 ID (선택사항, 지징하지 않으면 익명 ID 생성)
     */
    public async initialize(apiKey: string, appUserId?: string): Promise<void> {
        if (this.isInitialized) {
            // 이미 초기화되었더라도 사용자 ID가 바뀌었다면 식별 요청
            if (appUserId) {
                await this.logIn(appUserId);
            }
            return;
        }

        try {
            if (__DEV__) {
                Purchases.setLogLevel(LOG_LEVEL.DEBUG);
            }

            Purchases.configure({ apiKey, appUserID: appUserId });
            this.isInitialized = true;
            console.log('[RevenueCatService] Initialized', appUserId ? `with ID: ${appUserId}` : 'Anonymous');
        } catch (e) {
            console.error('[RevenueCatService] Configuration failed', e);
            throw e;
        }
    }

    /**
     * 사용자 정보 가져오기 (구독 상태 확인용)
     */
    public async getCustomerInfo(): Promise<CustomerInfo> {
        try {
            return await Purchases.getCustomerInfo();
        } catch (e) {
            console.error('[RevenueCatService] getCustomerInfo failed', e);
            throw e;
        }
    }

    /**
     * 사용 가능한 상품(Offerings) 가져오기
     */
    public async getOfferings(): Promise<PurchasesOffering | null> {
        try {
            const offerings = await Purchases.getOfferings();
            // Removed verbose offerings log in production/shared code

            if (!offerings.current) {
                console.warn('[RevenueCat] Current offering is null. Check if you set an offering as "Current" in the dashboard.');
                return null;
            }

            return offerings.current;
        } catch (e: any) {
            console.error('[RevenueCatService] getOfferings failed:', e);
            // 에러 메시지를 포함하여 다시 던짐
            throw new Error(e.message || 'Unknown RevenueCat error');
        }
    }

    /**
     * 상품 구매 요청
     * @param pkg 구매할 패키지 (Offerings에서 선택)
     */
    public async purchasePackage(pkg: PurchasesPackage): Promise<CustomerInfo> {
        try {
            const { customerInfo } = await Purchases.purchasePackage(pkg);
            console.log('[RevenueCatService] Purchase success');
            return customerInfo;
        } catch (e: any) {
            if (e.userCancelled) {
                console.log('[RevenueCatService] User cancelled purchase');
                throw new Error('USER_CANCELLED');
            }
            console.error('[RevenueCatService] purchasePackage failed', e);
            throw e;
        }
    }

    /**
     * 구매 복원
     */
    public async restorePurchases(): Promise<CustomerInfo> {
        try {
            const customerInfo = await Purchases.restorePurchases();
            console.log('[RevenueCatService] Restore success');
            return customerInfo;
        } catch (e) {
            console.error('[RevenueCatService] restorePurchases failed', e);
            throw e;
        }
    }

    /**
     * 사용자 식별 (로그인 시 사용)
     */
    public async logIn(appUserId: string): Promise<CustomerInfo> {
        try {
            const { customerInfo } = await Purchases.logIn(appUserId);
            return customerInfo;
        } catch (e) {
            console.error('[RevenueCatService] logIn failed', e);
            throw e;
        }
    }

    /**
     * 로그아웃
     */
    /**
     * 로그아웃
     */
    public async logOut(): Promise<CustomerInfo> {
        try {
            return await Purchases.logOut();
        } catch (e) {
            console.error('[RevenueCatService] logOut failed', e);
            throw e;
        }
    }

    /**
     * 고객 정보 업데이트 리스너 등록
     */
    public addCustomerInfoUpdateListener(listener: (info: CustomerInfo) => void): void {
        Purchases.addCustomerInfoUpdateListener(listener);
    }

    /**
     * 고객 정보 업데이트 리스너 제거
     */
    public removeCustomerInfoUpdateListener(listener: (info: CustomerInfo) => void): void {
        Purchases.removeCustomerInfoUpdateListener(listener);
    }
}
