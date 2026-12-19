--Boogie Down Lights Out
Duel.LoadScript("boogie.lua")
local s,id=GetID()
function s.initial_effect(c)
	--Tribute any number of Boogie Tokens your opponent controls, then destroy that many cards they control
	local e1=Effect.CreateEffect(c)
	e1:SetDescription(aux.Stringid(id,0))
	e1:SetCategory(CATEGORY_DESTROY)
	e1:SetType(EFFECT_TYPE_ACTIVATE)
	e1:SetProperty(EFFECT_FLAG_CARD_TARGET)
	e1:SetCode(EVENT_FREE_CHAIN)
	e1:SetHintTiming(0,TIMINGS_CHECK_MONSTER|TIMING_END_PHASE)
	e1:SetCountLimit(1,id,EFFECT_COUNT_CODE_OATH)
	e1:SetCost(s.cost)
	e1:SetTarget(s.target)
	e1:SetOperation(s.operation)
	c:RegisterEffect(e1)
end
s.listed_names={TOKEN_BOOGIE}
function s.tokfilter(c)
	return Boogie.IsToken(c) and c:IsReleasable()
end
function s.others(tp)
	return Duel.GetMatchingGroup(function(c) return not Boogie.IsToken(c) end,tp,0,LOCATION_ONFIELD,nil)
end
function s.cost(e,tp,eg,ep,ev,re,r,rp,chk)
	e:SetLabel(100)
	if chk==0 then return true end
end
function s.target(e,tp,eg,ep,ev,re,r,rp,chk,chkc)
	if chkc then return chkc:IsOnField() and chkc:IsControler(1-tp) end
	if chk==0 then
		if e:GetLabel()~=100 then return false end
		e:SetLabel(0)
		return Duel.IsExistingMatchingCard(s.tokfilter,tp,0,LOCATION_MZONE,1,nil) and #s.others(tp)>0
	end
	e:SetLabel(0)
	local max=math.min(Duel.GetMatchingGroupCount(s.tokfilter,tp,0,LOCATION_MZONE,nil),#s.others(tp))
	Duel.Hint(HINT_SELECTMSG,tp,HINTMSG_RELEASE)
	local tg=Duel.SelectMatchingCard(tp,s.tokfilter,tp,0,LOCATION_MZONE,1,max,nil)
	local n=Duel.Release(tg,REASON_COST)
	Duel.Hint(HINT_SELECTMSG,tp,HINTMSG_DESTROY)
	local g=Duel.SelectTarget(tp,aux.TRUE,tp,0,LOCATION_ONFIELD,n,n,e:GetHandler())
	Duel.SetOperationInfo(0,CATEGORY_DESTROY,g,#g,0,0)
end
function s.operation(e,tp)
	local g=Duel.GetTargetCards(e)
	if #g>0 then Duel.Destroy(g,REASON_EFFECT) end
end
