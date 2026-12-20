--Lattice of the Alia Terra
Duel.LoadScript("acesoul.lua")
local s,id=GetID()
function s.initial_effect(c)
	--If you have an "Alia Terra" or "Ace♡Soul" monster in your GY, you can Special Summon this card (from your hand)
	AceSoul.AddSummonProc(c,id,function(tp) return Duel.IsExistingMatchingCard(AceSoul.IsArchMonster,tp,LOCATION_GRAVE,0,1,nil) end)
	--Used as Link Material for a Zombie: that monster cannot be targeted by your opponent's card effects
	local e1=Effect.CreateEffect(c)
	e1:SetType(EFFECT_TYPE_SINGLE+EFFECT_TYPE_CONTINUOUS)
	e1:SetCode(EVENT_BE_MATERIAL)
	e1:SetCondition(s.matcon)
	e1:SetOperation(s.matop)
	c:RegisterEffect(e1)
	--Send this card from the field to the GY; add 1 Level 7 or lower Zombie monster, then discard 1 card
	local e2=Effect.CreateEffect(c)
	e2:SetDescription(aux.Stringid(id,1))
	e2:SetCategory(CATEGORY_TOHAND+CATEGORY_SEARCH+CATEGORY_HANDES)
	e2:SetType(EFFECT_TYPE_IGNITION)
	e2:SetRange(LOCATION_MZONE)
	e2:SetCountLimit(1,{id,2})
	e2:SetCost(Cost.SelfToGrave)
	e2:SetTarget(s.thtg)
	e2:SetOperation(s.thop)
	c:RegisterEffect(e2)
end
s.listed_series={SET_ACE_SOUL,SET_ALIA_TERRA}
function s.matcon(e,tp,eg,ep,ev,re,r)
	local rc=e:GetHandler():GetReasonCard()
	return r&REASON_LINK~=0 and rc and rc:IsRace(RACE_ZOMBIE) and Duel.GetFlagEffect(e:GetHandlerPlayer(),id)==0
end
function s.matop(e,tp)
	local c=e:GetHandler()
	local rc=c:GetReasonCard()
	Duel.RegisterFlagEffect(c:GetControler(),id,RESET_PHASE|PHASE_END,0,1)
	local e1=Effect.CreateEffect(c)
	e1:SetDescription(3061)
	e1:SetType(EFFECT_TYPE_SINGLE)
	e1:SetProperty(EFFECT_FLAG_CLIENT_HINT)
	e1:SetCode(EFFECT_CANNOT_BE_EFFECT_TARGET)
	e1:SetValue(aux.tgoval)
	e1:SetReset(RESET_EVENT|RESETS_STANDARD)
	rc:RegisterEffect(e1,true)
end
function s.thfilter(c)
	return c:IsRace(RACE_ZOMBIE) and c:IsLevelBelow(7) and c:IsMonster() and c:IsAbleToHand()
end
function s.thtg(e,tp,eg,ep,ev,re,r,rp,chk)
	if chk==0 then return Duel.IsExistingMatchingCard(s.thfilter,tp,LOCATION_DECK,0,1,nil) end
	Duel.SetOperationInfo(0,CATEGORY_TOHAND,nil,1,tp,LOCATION_DECK)
	Duel.SetOperationInfo(0,CATEGORY_HANDES,nil,0,tp,1)
end
function s.thop(e,tp)
	if AceSoul.Search(tp,s.thfilter) then
		Duel.ShuffleHand(tp)
		Duel.BreakEffect()
		Duel.DiscardHand(tp,nil,1,1,REASON_EFFECT|REASON_DISCARD)
	end
	AceSoul.ZombieLock(e,tp)
end
