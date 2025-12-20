import Purchases, {
    PurchasesPackage,
    PurchasesOffering,
    CustomerInfo,
    LOG_LEVEL,
} from 'react-native-purchases';
import { Platform } from 'react-native';

export class RevenueCatService {
    private static instance: RevenueCatService;
    private isConfigured = false;

    private constructor() { }

    public static getInstance(): RevenueCatService {
        if (!RevenueCatService.instance) {
            RevenueCatService.instance = new RevenueCatService();
        }
        return RevenueCatService.instance;
    }

    /**
     * RevenueCat 초기화
     * @param apiKey Platform별 API Key
     * @param userId (Optional) 사용자 식별 ID (로그인 시)
     * @param logLevel (Optional) 로그 레벨 (기본: ERROR, 디버깅 시 DEBUG)
     */
    public configure(apiKey: string, userId?: string, logLevel: LOG_LEVEL = LOG_LEVEL.ERROR): void {
        if (this.isConfigured) {
            // 이미 설정된 경우 재설정하지 않음(경고만)
            // 로그인 사용자 변경 처리는 별도로 logIn/logOut 사용 권장
            if (userId) {
                this.logIn(userId);
            }
            return;
        }

        if (Platform.OS === 'ios' || Platform.OS === 'android') {
            Purchases.setLogLevel(logLevel);
            Purchases.configure({ apiKey });
            if (userId) {
                Purchases.logIn(userId);
            }
            this.isConfigured = true;
        } else {
            console.warn('[RevenueCatService] Not supported on this platform (web/other).');
        }
    }

    /**
     * 사용자 로그인 (식별)
     * @param userId 사용자 고유 ID
     */
    public async logIn(userId: string): Promise<CustomerInfo> {
        try {
            const { customerInfo } = await Purchases.logIn(userId);
            return customerInfo;
        } catch (e) {
            console.error('[RevenueCatService] logIn failed', e);
            throw e;
        }
    }

    /**
     * 사용자 로그아웃 (익명 상태로 전환)
     */
    public async logOut(): Promise<CustomerInfo> {
        try {
            // v9+ returns CustomerInfo directly
            const customerInfo = await Purchases.logOut();
            return customerInfo;
        } catch (e) {
            console.error('[RevenueCatService] logOut failed', e);
            throw e;
        }
    }

    /**
     * 현재 활성화된 Offerings 가져오기
     */
    public async getOfferings(): Promise<PurchasesOffering | null> {
        try {
            const offerings = await Purchases.getOfferings();
            return offerings.current;
        } catch (e) {
            console.error('[RevenueCatService] getOfferings failed', e);
            return null;
        }
    }

    /**
     * 패키지 구매
     * @param pkg 구매할 패키지 객체
     */
    public async purchasePackage(pkg: PurchasesPackage): Promise<{
        success: boolean;
        customerInfo: CustomerInfo;
        userCancelled: boolean;
    }> {
        try {
            const { customerInfo } = await Purchases.purchasePackage(pkg);
            return { success: true, customerInfo, userCancelled: false };
        } catch (e: any) {
            if (e.userCancelled) {
                return { success: false, customerInfo: e.customerInfo, userCancelled: true };
            }
            // console.error는 호출부에서 처리하도록 에러를 던짐
            throw e;
        }
    }

    /**
     * 구매 내역 복원
     */
    public async restorePurchases(): Promise<CustomerInfo> {
        try {
            const customerInfo = await Purchases.restorePurchases();
            return customerInfo;
        } catch (e) {
            console.error('[RevenueCatService] restorePurchases failed', e);
            throw e;
        }
    }

    /**
     * 특정 Entitlement(권한) 활성화 여부 확인
     * @param entitlementId RevenueCat 대시보드에서 설정한 Entitlement Identifier (예: 'premium')
     * @param customerInfo (Optional) 최신 정보를 원하면 생략, 이미 받은 정보가 있으면 전달
     */
    public async checkEntitlement(entitlementId: string, customerInfo?: CustomerInfo): Promise<boolean> {
        try {
            const info = customerInfo ?? (await Purchases.getCustomerInfo());
            return info.entitlements.active[entitlementId] !== undefined;
        } catch (e) {
            console.error('[RevenueCatService] checkEntitlement failed', e);
            return false;
        }
    }

    public async getCustomerInfo(): Promise<CustomerInfo> {
        return await Purchases.getCustomerInfo();
    }
}
